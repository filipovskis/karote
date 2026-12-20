import hmac

from django.conf import settings
from django.db.models import Count, Max, Q
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from restaurants.models import Restaurant

from .models import SmsMessage
from .services import handle_inbound
from .utils import normalize_phone


class InboundWebhookView(APIView):
    """POST /api/sms/inbound/ — called by the SMS gateway when a reply arrives.

    Protected by a shared secret header instead of a session, so CSRF does not
    apply (no cookies are used). Body: {"from": "+371...", "text": "4821 YES"}.
    """

    authentication_classes = []

    def post(self, request):
        secret = request.headers.get("X-Webhook-Secret", "")
        if not hmac.compare_digest(secret, settings.SMS_WEBHOOK_SECRET):
            raise PermissionDenied("Invalid webhook secret.")
        sender, text = request.data.get("from"), request.data.get("text")
        if not sender or not text:
            raise ValidationError({"detail": "'from' and 'text' are required."})
        msg = handle_inbound(sender, text)
        return Response({"id": msg.id, "result": msg.result})


def _check_simulator_access(request):
    if settings.SMS_SIMULATOR_PUBLIC:
        return
    if not (request.user.is_authenticated and request.user.is_admin):
        raise PermissionDenied("The SMS simulator is available to administrators only.")


class SimulatorPhonesView(APIView):
    """Every phone number that has SMS traffic, labelled as restaurant or customer."""

    def get(self, request):
        _check_simulator_access(request)
        rows = SmsMessage.objects.values("phone").annotate(
            last=Max("created_at"), count=Count("id"),
            pending=Count("id", filter=Q(kind=SmsMessage.Kind.ORDER_REQUEST, order__status="pending")),
        ).order_by("-last")
        restaurants = {r.phone: r.name for r in Restaurant.objects.all()}
        users = {u.phone: (u.name or u.email) for u in User.objects.exclude(phone="")}
        result = []
        for r in rows:
            label = restaurants.get(r["phone"])
            kind = "restaurant" if label else "customer"
            result.append({
                "phone": r["phone"], "label": label or users.get(r["phone"], "Unknown"), "kind": kind,
                "last": r["last"], "count": r["count"], "pending": r["pending"],
            })
        # Restaurants without traffic yet, so they can be selected too.
        known = {r["phone"] for r in result}
        for phone, name in restaurants.items():
            if phone not in known:
                result.append({"phone": phone, "label": name, "kind": "restaurant", "last": None, "count": 0, "pending": 0})
        return Response({"results": result})


class SimulatorMessagesView(APIView):
    def get(self, request):
        _check_simulator_access(request)
        try:
            phone = normalize_phone(request.query_params.get("phone", ""))
        except ValueError as exc:
            raise ValidationError({"phone": str(exc)})
        msgs = SmsMessage.objects.filter(phone=phone).select_related("order").order_by("-created_at")[:100]
        return Response({"results": [
            {
                "id": m.id, "direction": m.direction, "kind": m.kind, "body": m.body, "result": m.result,
                "created_at": m.created_at, "order_id": m.order_id,
                "order_status": m.order.status if m.order else None,
                "order_code": m.order.sms_code if m.order else None,
            }
            for m in reversed(list(msgs))
        ]})


class SimulatorReplyView(APIView):
    """Simulates the phone owner replying. Goes through the same handler as the real webhook."""

    def post(self, request):
        _check_simulator_access(request)
        phone, text = request.data.get("phone", ""), (request.data.get("text") or "").strip()
        if not text:
            raise ValidationError({"text": "Message cannot be empty."})
        msg = handle_inbound(phone, text)
        return Response({"id": msg.id, "result": msg.result}, status=status.HTTP_201_CREATED)
