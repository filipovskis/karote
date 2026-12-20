"""SMS provider abstraction.

The rest of the application only calls ``send_sms``. Switching from the
simulator to a real gateway (an Android SMS gateway, Twilio, a local Latvian
operator) means adding one class here and changing SMS_PROVIDER; inbound
replies always arrive at the same webhook (``/api/sms/inbound``).
"""
from __future__ import annotations

from django.conf import settings

from .models import SmsMessage


class BaseSmsProvider:
    name = "base"

    def send(self, to: str, body: str, *, kind: str, order=None) -> SmsMessage:
        raise NotImplementedError


class SimulatorProvider(BaseSmsProvider):
    """Stores the message; it becomes visible on the SMS simulator page."""

    name = "simulator"

    def send(self, to, body, *, kind, order=None):
        return SmsMessage.objects.create(
            direction=SmsMessage.Direction.OUTBOUND, kind=kind, phone=to, body=body, order=order
        )


PROVIDERS = {SimulatorProvider.name: SimulatorProvider}


def get_provider() -> BaseSmsProvider:
    cls = PROVIDERS.get(settings.SMS_PROVIDER)
    if cls is None:
        raise RuntimeError(f"Unknown SMS_PROVIDER '{settings.SMS_PROVIDER}'")
    return cls()


def send_sms(to: str, body: str, *, kind: str = SmsMessage.Kind.NOTICE, order=None) -> SmsMessage:
    return get_provider().send(to, body, kind=kind, order=order)
