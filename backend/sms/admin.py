from django.contrib import admin

from .models import SmsMessage


@admin.register(SmsMessage)
class SmsAdmin(admin.ModelAdmin):
    list_display = ["created_at", "direction", "kind", "phone", "body", "result"]
    list_filter = ["direction", "kind"]
