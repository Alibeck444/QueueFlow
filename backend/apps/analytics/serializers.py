from rest_framework import serializers

from apps.tickets.models import QueueEvent


class EventSerializer(serializers.ModelSerializer):
    ticket_code = serializers.CharField(source="ticket.code", read_only=True)
    service = serializers.CharField(source="ticket.service.name", read_only=True)
    event_display = serializers.CharField(source="get_event_type_display", read_only=True)
    actor_name = serializers.CharField(source="actor.username", read_only=True, default=None)

    class Meta:
        model = QueueEvent
        fields = ("id", "ticket_code", "service", "event_type", "event_display", "actor_name", "created_at")
        read_only_fields = fields