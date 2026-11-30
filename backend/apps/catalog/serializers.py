from rest_framework import serializers

from .models import Organization, Service


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ("id", "name", "address", "parent")


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ("id", "organization", "name", "prefix", "avg_duration_minutes")