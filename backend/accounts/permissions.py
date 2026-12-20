from rest_framework.permissions import BasePermission


class IsAdmin(BasePermission):
    message = "Administrator rights are required."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_admin)


class HasVerifiedPhone(BasePermission):
    message = "Please verify your phone number before placing an order."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.phone_verified)
