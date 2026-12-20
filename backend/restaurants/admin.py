from django.contrib import admin

from .models import Dish, Favorite, MenuCategory, Restaurant


class CategoryInline(admin.TabularInline):
    model = MenuCategory
    extra = 0


@admin.register(Restaurant)
class RestaurantAdmin(admin.ModelAdmin):
    list_display = ["name", "cuisine", "phone", "is_active"]
    list_filter = ["cuisine", "is_active"]
    search_fields = ["name", "address"]
    inlines = [CategoryInline]


@admin.register(Dish)
class DishAdmin(admin.ModelAdmin):
    list_display = ["name", "restaurant", "category", "price", "is_available"]
    list_filter = ["restaurant", "is_available"]
    search_fields = ["name"]


admin.site.register(Favorite)
