from django.contrib.auth import logout
from django.http import JsonResponse


class BlockedUserMiddleware:
    """Ends the session of a blocked user on the very next request.

    Because sessions are stored server-side, a block by an administrator takes
    effect immediately, which would not be possible with self-contained tokens.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated and getattr(user, "is_blocked", False):
            reason = user.block_reason
            logout(request)
            if request.path.startswith("/api/"):
                return JsonResponse(
                    {"detail": "Your account has been blocked by an administrator.", "reason": reason, "code": "blocked"},
                    status=403,
                )
        return self.get_response(request)
