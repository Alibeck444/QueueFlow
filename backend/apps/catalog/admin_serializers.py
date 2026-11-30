from rest_framework import serializers

from apps.accounts.models import User

from .models import Organization, Service, ServiceWindow


class AdminOrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ("id", "name", "address", "parent", "is_active", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_parent(self, value):
        if value is not None and self.instance is not None and value.pk == self.instance.pk:
            raise serializers.ValidationError("Организация не может быть филиалом самой себя.")
        return value


class AdminServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ("id", "organization", "name", "prefix", "avg_duration_minutes", "is_active")
        read_only_fields = ("id",)

    def validate_prefix(self, value):
        value = value.strip().upper()
        if not value.isalpha():
            raise serializers.ValidationError("Префикс: от 1 до 3 букв.")
        return value


class AdminWindowSerializer(serializers.ModelSerializer):
    staff = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.STAFF), allow_null=True, required=False
    )
    services = serializers.PrimaryKeyRelatedField(
        queryset=Service.objects.all(), many=True, required=False
    )

    class Meta:
        model = ServiceWindow
        fields = ("id", "organization", "number", "staff", "services", "is_active")
        read_only_fields = ("id",)

    def validate(self, attrs):
        organization = attrs.get("organization")
        if self.instance is not None:
            if organization is not None and organization.pk != self.instance.organization_id:
                raise serializers.ValidationError({"organization": "Организацию окна изменить нельзя."})
            organization = self.instance.organization
        services = attrs.get("services")
        if services and organization is not None:
            foreign = [s.name for s in services if s.organization_id != organization.pk]
            if foreign:
                raise serializers.ValidationError(
                    {"services": "Услуги другой организации: " + ", ".join(foreign)}
                )
        return attrs