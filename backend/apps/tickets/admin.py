from django.contrib import admin

from .models import QueueEvent, Ticket


class QueueEventInline(admin.TabularInline):
    model = QueueEvent
    extra = 0
    readonly_fields = ("event_type", "actor", "created_at")
    can_delete = False


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ("code", "service", "visitor", "window", "status", "date", "created_at")
    list_filter = ("status", "date", "service__organization")
    search_fields = ("visitor__username", "service__name")
    inlines = [QueueEventInline]


@admin.register(QueueEvent)
class QueueEventAdmin(admin.ModelAdmin):
    list_display = ("ticket", "event_type", "actor", "created_at")
    list_filter = ("event_type",)