from django.db.models import ProtectedError
from rest_framework import viewsets
from rest_framework.exceptions import ValidationError

from apps.accounts.permissions import IsAdminRole

from .admin_serializers import (
    AdminOrganizationSerializer, AdminServiceSerializer, AdminWindowSerializer,
)
from .models import Organization, Service, ServiceWindow


class ProtectedDeleteMixin:
    """Вместо ошибки 500 отвечаем понятным 400, если на запись есть ссылки."""

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError:
            raise ValidationError({
                "detail": "Нельзя удалить: есть связанные записи (талоны, услуги или окна). "
                          "Деактивируйте запись вместо удаления."
            })


class AdminOrganizationViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = AdminOrganizationSerializer
    queryset = Organization.objects.all()


class AdminServiceViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = AdminServiceSerializer
    queryset = Service.objects.select_related("organization")

    def get_queryset(self):
        queryset = super().get_queryset()
        organization = self.request.query_params.get("organization")
        if organization and organization.isdigit():
            queryset = queryset.filter(organization_id=organization)
        return queryset


class AdminWindowViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = AdminWindowSerializer
    queryset = ServiceWindow.objects.select_related("organization", "staff").prefetch_related("services")

    def get_queryset(self):
        queryset = super().get_queryset()
        organization = self.request.query_params.get("organization")
        if organization and organization.isdigit():
            queryset = queryset.filter(organization_id=organization)
        return queryset