from rest_framework import serializers

from apps.catalog.models import Service

from . import services
from .models import Ticket


class ServiceBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ("id", "name", "prefix")


class TicketSerializer(serializers.ModelSerializer):
    code = serializers.CharField(read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    service = ServiceBriefSerializer(read_only=True)
    visitor_name = serializers.CharField(source="visitor.username", read_only=True)
    window_number = serializers.SerializerMethodField()
    queue = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = (
            "id", "code", "number", "date", "status", "status_display", "service",
            "visitor_name", "window_number", "queue",
            "created_at", "called_at", "started_at", "finished_at",
        )
        read_only_fields = fields

    def get_window_number(self, obj):
        return obj.window.number if obj.window else None

    def get_queue(self, obj):
        return services.get_queue_info(obj)


class TicketCreateSerializer(serializers.Serializer):
    service = serializers.PrimaryKeyRelatedField(
        queryset=Service.objects.select_related("organization")
    )