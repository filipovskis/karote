from django.contrib import admin

from .models import Order, OrderItem, Rating, SupportMessage


class ItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "restaurant", "status", "total", "created_at"]
    list_filter = ["status", "support_status"]
    inlines = [ItemInline]


admin.site.register(Rating)
admin.site.register(SupportMessage)
