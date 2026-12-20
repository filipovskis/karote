import secrets
from datetime import timedelta

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class Order(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for restaurant"
        ACCEPTED = "accepted", "Accepted by restaurant"
        REJECTED = "rejected", "Rejected by restaurant"
        EXPIRED = "expired", "Restaurant did not respond"
        CANCELLED = "cancelled", "Cancelled by customer"
        ON_THE_WAY = "on_the_way", "On the way"
        DELIVERED = "delivered", "Delivered"

    class SupportStatus(models.TextChoices):
        NONE = "none", "No request"
        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved"

    FINAL_STATUSES = {Status.REJECTED, Status.EXPIRED, Status.CANCELLED, Status.DELIVERED}

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders")
    restaurant = models.ForeignKey("restaurants.Restaurant", on_delete=models.PROTECT, related_name="orders")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING, db_index=True)
    sms_code = models.CharField(max_length=4, db_index=True, help_text="Code the restaurant quotes in its SMS reply")

    # Delivery
    address = models.CharField(max_length=255)
    address_note = models.CharField(max_length=255, blank=True, help_text="Apartment, door code, etc.")
    lat = models.DecimalField(max_digits=9, decimal_places=6)
    lng = models.DecimalField(max_digits=9, decimal_places=6)
    customer_phone = models.CharField(max_length=20)
    distance_km = models.DecimalField(max_digits=6, decimal_places=2)
    distance_source = models.CharField(max_length=10, default="osrm")
    eta_minutes = models.PositiveSmallIntegerField(default=0)

    # Money (all prices are snapshots at the time of ordering)
    subtotal = models.DecimalField(max_digits=8, decimal_places=2)
    base_delivery_fee = models.DecimalField(max_digits=7, decimal_places=2)
    surge_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=1)
    surge_reasons = models.JSONField(default=list, blank=True)
    weather_summary = models.CharField(max_length=120, blank=True)
    delivery_fee = models.DecimalField(max_digits=7, decimal_places=2)
    service_fee = models.DecimalField(max_digits=7, decimal_places=2)
    tip = models.DecimalField(max_digits=7, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=8, decimal_places=2, help_text="Amount the customer pays, tip included")

    # Cash payment
    payment_method = models.CharField(max_length=10, default="cash")
    cash_given = models.DecimalField(max_digits=8, decimal_places=2)
    change_due = models.DecimalField(max_digits=8, decimal_places=2)

    support_status = models.CharField(max_length=10, choices=SupportStatus.choices, default=SupportStatus.NONE, db_index=True)
    reject_reason = models.CharField(max_length=255, blank=True)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    responded_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "-created_at"])]

    def __str__(self):
        return f"Order #{self.pk} ({self.get_status_display()})"

    @staticmethod
    def new_sms_code() -> str:
        """4-digit code, unique among orders still waiting for an answer."""
        for _ in range(50):
            code = f"{secrets.randbelow(9000) + 1000}"
            if not Order.objects.filter(sms_code=code, status=Order.Status.PENDING).exists():
                return code
        return f"{secrets.randbelow(9000) + 1000}"

    @property
    def confirm_deadline(self):
        return self.created_at + timedelta(minutes=settings.ORDER_CONFIRM_TIMEOUT_MINUTES)

    def expire_if_overdue(self) -> bool:
        """Lazily expire orders the restaurant did not answer in time."""
        if self.status == self.Status.PENDING and timezone.now() > self.confirm_deadline:
            self.status = self.Status.EXPIRED
            self.responded_at = timezone.now()
            self.save(update_fields=["status", "responded_at", "updated_at"])
            return True
        return False


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    dish = models.ForeignKey("restaurants.Dish", null=True, on_delete=models.SET_NULL, related_name="+")
    name = models.CharField(max_length=120)
    unit_price = models.DecimalField(max_digits=7, decimal_places=2)
    quantity = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(50)])
    line_total = models.DecimalField(max_digits=8, decimal_places=2)


class Rating(models.Model):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="rating")
    stars = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    comment = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class SupportMessage(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="support_messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    from_staff = models.BooleanField(default=False)
    text = models.CharField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
