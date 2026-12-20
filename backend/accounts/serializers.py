from django.contrib.auth import password_validation
from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    is_admin = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "name", "role", "is_admin", "phone", "phone_verified", "address", "lat", "lng", "date_joined"]
        read_only_fields = ["id", "email", "role", "is_admin", "phone", "phone_verified", "date_joined"]


class RegisterSerializer(serializers.Serializer):
    email = serializers.EmailField()
    name = serializers.CharField(max_length=120)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_email(self, value):
        value = value.lower().strip()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("An account with this e-mail already exists.")
        return value

    def validate(self, attrs):
        user = User(email=attrs["email"], name=attrs["name"])
        password_validation.validate_password(attrs["password"], user)  # min 8 chars, not common, not numeric
        return attrs

    def create(self, validated):
        return User.objects.create_user(email=validated["email"], password=validated["password"], name=validated["name"])


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)


class AdminUserSerializer(serializers.ModelSerializer):
    order_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = [
            "id", "email", "name", "role", "phone", "phone_verified", "is_blocked", "block_reason",
            "blocked_at", "date_joined", "last_login", "order_count",
        ]
