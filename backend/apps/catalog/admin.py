from django.contrib import admin

from .models import Organization, Service, ServiceWindow


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "address", "parent", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "address")


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ("name", "organization", "prefix", "avg_duration_minutes", "is_active")
    list_filter = ("organization", "is_active")
    search_fields = ("name",)


@admin.register(ServiceWindow)
class ServiceWindowAdmin(admin.ModelAdmin):
    list_display = ("number", "organization", "staff", "is_active")
    list_filter = ("organization", "is_active")
    filter_horizontal = ("services",)