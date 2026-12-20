import re

_DIGITS = re.compile(r"[^\d+]")
E164 = re.compile(r"^\+\d{8,15}$")


def normalize_phone(raw: str, default_country_code: str = "371") -> str:
    """Return the number in E.164 form (+37120000000) or raise ValueError.

    Latvian numbers are 8 digits, so an 8-digit input gets +371 prepended.
    """
    value = _DIGITS.sub("", (raw or "").strip())
    if value.startswith("00"):
        value = "+" + value[2:]
    if not value.startswith("+"):
        if len(value) == 8:
            value = f"+{default_country_code}{value}"
        else:
            value = "+" + value
    if not E164.match(value):
        raise ValueError("Enter a valid phone number, e.g. +371 20000000.")
    return value
