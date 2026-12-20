import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.hashers import check_password, make_password
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from sms.models import SmsMessage
from sms.providers import send_sms
from sms.utils import normalize_phone

from .models import PhoneVerification, User
from .permissions import IsAdmin
from .serializers import AdminUserSerializer, LoginSerializer, RegisterSerializer, UserSerializer


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Sets the CSRF cookie; the frontend calls this once on start-up."""

    def get(self, request):
        return Response({"ok": True})


class RegisterView(APIView):
    throttle_scope = "login"

    def post(self, request):
        s = RegisterSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = s.save()
        login(request, user)  # rotates the session id (session fixation protection)
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    throttle_scope = "login"

    def post(self, request):
        s = LoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        email = s.validated_data["email"].lower().strip()
        user = authenticate(request, email=email, password=s.validated_data["password"])
        if user is None:
            raise ValidationError({"detail": "Incorrect e-mail or password."})
        if user.is_blocked:
            raise ValidationError({"detail": "Your account has been blocked by an administrator.", "code": "blocked"})
        login(request, user)
        return Response(UserSerializer(user).data)


class LogoutView(APIView):
    def post(self, request):
        logout(request)  # deletes the server-side session
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    def get(self, request):
        if not request.user.is_authenticated:
            return Response({"user": None})
        return Response({"user": UserSerializer(request.user).data})

    def patch(self, request):
        if not request.user.is_authenticated:
            return Response(status=status.HTTP_401_UNAUTHORIZED)
        s = UserSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response({"user": s.data})


class PhoneSendCodeView(APIView):
    """Send a 6-digit verification code by SMS."""

    permission_classes = [IsAuthenticated]
    throttle_scope = "otp"

    def post(self, request):
        try:
            phone = normalize_phone(request.data.get("phone", ""))
        except ValueError as exc:
            raise ValidationError({"phone": str(exc)})
        code = f"{secrets.randbelow(1_000_000):06d}"
        PhoneVerification.objects.filter(user=request.user, used=False).update(used=True)
        PhoneVerification.objects.create(
            user=request.user,
            phone=phone,
            code_hash=make_password(code),  # the code itself is never stored
            expires_at=timezone.now() + timedelta(minutes=settings.OTP_TTL_MINUTES),
        )
        send_sms(phone, f"Karote verification code: {code}. It expires in {settings.OTP_TTL_MINUTES} minutes.", kind=SmsMessage.Kind.OTP)
        return Response({"phone": phone, "expires_in_minutes": settings.OTP_TTL_MINUTES})


class PhoneVerifyView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "otp"

    def post(self, request):
        code = str(request.data.get("code", "")).strip()
        pv = PhoneVerification.objects.filter(user=request.user, used=False, expires_at__gt=timezone.now()).first()
        if pv is None:
            raise ValidationError({"code": "The code has expired. Please request a new one."})
        if pv.attempts >= 5:
            pv.used = True
            pv.save(update_fields=["used"])
            raise ValidationError({"code": "Too many attempts. Please request a new code."})
        if not check_password(code, pv.code_hash):
            pv.attempts += 1
            pv.save(update_fields=["attempts"])
            raise ValidationError({"code": "Incorrect code."})
        pv.used = True
        pv.save(update_fields=["used"])
        user = request.user
        user.phone, user.phone_verified = pv.phone, True
        user.save(update_fields=["phone", "phone_verified"])
        return Response({"user": UserSerializer(user).data})


# ---------------------------------------------------------------------------
# Administration of users
# ---------------------------------------------------------------------------
class AdminUserListView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = User.objects.annotate(order_count=Count("orders")).order_by("-date_joined")
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(Q(email__icontains=q) | Q(name__icontains=q) | Q(phone__icontains=q))
        if request.query_params.get("blocked") == "1":
            qs = qs.filter(is_blocked=True)
        return Response({"results": AdminUserSerializer(qs[:200], many=True).data})


class AdminUserBlockView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk, action):
        user = get_object_or_404(User, pk=pk)
        if user.pk == request.user.pk:
            raise ValidationError({"detail": "You cannot block yourself."})
        if user.is_admin and action == "block":
            raise ValidationError({"detail": "Administrators cannot be blocked."})
        if action == "block":
            reason = (request.data.get("reason") or "").strip()
            if not reason:
                raise ValidationError({"reason": "Please give a reason."})
            user.is_blocked, user.block_reason, user.blocked_at = True, reason[:255], timezone.now()
        else:
            user.is_blocked, user.block_reason, user.blocked_at = False, "", None
        user.save(update_fields=["is_blocked", "block_reason", "blocked_at"])
        return Response(AdminUserSerializer(user).data)
