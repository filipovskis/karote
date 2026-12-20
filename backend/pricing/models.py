from decimal import Decimal

from django.db import models


class PricingSettings(models.Model):
    """Single-row table with all tariff parameters, editable by admins."""

    base_delivery_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("1.49"))
    per_km_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.45"))
    min_delivery_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("1.99"))
    max_delivery_distance_km = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("10"))

    service_fee_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("5"))
    min_service_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.39"))
    max_service_fee = models.DecimalField(max_digits=6, decimal_places=2, default=Decimal("2.99"))

    # Bad-weather multipliers applied to the delivery fee.
    drizzle_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.10"))
    rain_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.25"))
    snow_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.40"))
    storm_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.50"))
    wind_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.15"))
    wind_threshold_kmh = models.DecimalField(max_digits=5, decimal_places=1, default=Decimal("40"))
    frost_multiplier = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.15"))
    frost_threshold_c = models.DecimalField(max_digits=4, decimal_places=1, default=Decimal("-10"))
    surge_cap = models.DecimalField(max_digits=4, decimal_places=2, default=Decimal("1.80"))

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "pricing settings"
        verbose_name_plural = "pricing settings"

    def __str__(self):
        return "Pricing settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls) -> "PricingSettings":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj
