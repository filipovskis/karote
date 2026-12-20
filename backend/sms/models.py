from django.db import models


class SmsMessage(models.Model):
    """Every SMS that Karote sends or receives.

    With the simulator provider this table *is* the phone network: outgoing
    messages are shown on the simulator page and replies typed there are
    processed exactly like a real inbound webhook.
    """

    class Direction(models.TextChoices):
        OUTBOUND = "out", "Outbound"
        INBOUND = "in", "Inbound"

    class Kind(models.TextChoices):
        ORDER_REQUEST = "order_request", "Order confirmation request"
        OTP = "otp", "Phone verification code"
        NOTICE = "notice", "Notice"
        REPLY = "reply", "Reply from phone"

    direction = models.CharField(max_length=3, choices=Direction.choices)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.NOTICE)
    phone = models.CharField(max_length=20, db_index=True, help_text="The external party (recipient or sender)")
    body = models.TextField()
    order = models.ForeignKey("orders.Order", null=True, blank=True, on_delete=models.SET_NULL, related_name="sms_messages")
    result = models.CharField(max_length=255, blank=True, help_text="How an inbound message was processed")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        arrow = "→" if self.direction == self.Direction.OUTBOUND else "←"
        return f"{arrow} {self.phone}: {self.body[:40]}"
