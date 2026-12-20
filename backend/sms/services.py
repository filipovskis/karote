"""Processing of inbound SMS replies from restaurants."""
import re

from django.db import transaction
from django.utils import timezone

from .models import SmsMessage
from .providers import send_sms
from .utils import normalize_phone

REPLY_RE = re.compile(r"^\s*#?(?P<code>\d{4})\s*[,.:\-]?\s*(?P<answer>yes|y|ok|ja|jā|да|no|n|ne|нет)\b(?P<rest>.*)$", re.I | re.S)
POSITIVE = {"yes", "y", "ok", "ja", "jā", "да"}


def handle_inbound(from_phone: str, text: str) -> SmsMessage:
    """Match a reply like '4821 YES' to a pending order of the sending restaurant.

    The reply is accepted only if it comes from the restaurant's official
    number — another phone cannot confirm or reject someone else's order.
    """
    from orders.models import Order  # local import avoids a circular dependency

    try:
        phone = normalize_phone(from_phone)
    except ValueError:
        phone = (from_phone or "")[:20]

    msg = SmsMessage.objects.create(direction=SmsMessage.Direction.INBOUND, kind=SmsMessage.Kind.REPLY, phone=phone, body=text[:1000])

    match = REPLY_RE.match(text or "")
    if not match:
        msg.result = "Not understood"
        msg.save(update_fields=["result"])
        send_sms(phone, "Karote: reply not understood. Send e.g. '4821 YES' or '4821 NO'.")
        return msg

    code, answer = match["code"], match["answer"].lower()
    with transaction.atomic():
        order = (
            Order.objects.select_for_update()
            .filter(sms_code=code, restaurant__phone=phone)
            .order_by("-created_at")
            .first()
        )
        if order is None:
            msg.result = f"No order {code} for this number"
            msg.save(update_fields=["result"])
            send_sms(phone, f"Karote: order {code} was not found for this phone number.")
            return msg
        msg.order = order
        order.expire_if_overdue()
        if order.status != Order.Status.PENDING:
            msg.result = f"Order already {order.status}"
            msg.save(update_fields=["order", "result"])
            send_sms(phone, f"Karote: order {code} is already {order.get_status_display().lower()}.", order=order)
            return msg

        accepted = answer in POSITIVE
        order.status = Order.Status.ACCEPTED if accepted else Order.Status.REJECTED
        order.responded_at = timezone.now()
        if not accepted:
            order.reject_reason = match["rest"].strip(" .,-:")[:255]
        order.save(update_fields=["status", "responded_at", "reject_reason", "updated_at"])
        msg.result = "Order accepted" if accepted else "Order rejected"
        msg.save(update_fields=["order", "result"])

    send_sms(
        phone,
        f"Karote: order {code} {'ACCEPTED. Thank you!' if accepted else 'REJECTED. The customer has been notified.'}",
        order=order,
    )
    return msg
