from datetime import datetime, time

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class Restaurant(models.Model):
    """A partner restaurant. Only administrators create restaurants."""

    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True)
    description = models.TextField(blank=True)
    cuisine = models.CharField(max_length=60, db_index=True)
    emoji = models.CharField(max_length=8, default="🍽️")
    image_url = models.URLField(blank=True)

    address = models.CharField(max_length=255)
    lat = models.DecimalField(max_digits=9, decimal_places=6)
    lng = models.DecimalField(max_digits=9, decimal_places=6)

    # Official number: order requests are sent here and replies must come from it.
    phone = models.CharField(max_length=20)

    open_time = models.TimeField(default=time(0, 0))
    close_time = models.TimeField(default=time(0, 0), help_text="Equal to open time = open 24 hours")
    delivery_radius_km = models.DecimalField(max_digits=5, decimal_places=2, default=8)
    prep_minutes = models.PositiveSmallIntegerField(default=20)
    min_order = models.DecimalField(max_digits=7, decimal_places=2, default=0)

    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name)[:120] or "restaurant"
            slug, n = base, 2
            while Restaurant.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug, n = f"{base}-{n}", n + 1
            self.slug = slug
        super().save(*args, **kwargs)

    def is_open_at(self, moment: datetime | None = None) -> bool:
        now = timezone.localtime(moment or timezone.now()).time()
        if self.open_time == self.close_time:
            return True
        if self.open_time < self.close_time:
            return self.open_time <= now < self.close_time
        return now >= self.open_time or now < self.close_time  # closes after midnight

    @property
    def is_open(self) -> bool:
        return self.is_open_at()


class MenuCategory(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="categories")
    name = models.CharField(max_length=80)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        verbose_name_plural = "menu categories"

    def __str__(self):
        return f"{self.restaurant.name} / {self.name}"


class Dish(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="dishes")
    category = models.ForeignKey(MenuCategory, on_delete=models.CASCADE, related_name="dishes")
    name = models.CharField(max_length=120)
    description = models.CharField(max_length=500, blank=True)
    price = models.DecimalField(max_digits=7, decimal_places=2)
    image_url = models.URLField(blank=True)
    is_available = models.BooleanField(default=True)
    is_vegetarian = models.BooleanField(default=False)
    is_spicy = models.BooleanField(default=False)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        verbose_name_plural = "dishes"
        indexes = [models.Index(fields=["restaurant", "is_available"])]

    def __str__(self):
        return self.name


class Favorite(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favorites")
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "restaurant"], name="unique_favorite")]
        ordering = ["-created_at"]
