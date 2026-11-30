from rest_framework import generics

from .models import Organization, Service
from .serializers import OrganizationSerializer, ServiceSerializer


class OrganizationListView(generics.ListAPIView):
    serializer_class = OrganizationSerializer
    queryset = Organization.objects.filter(is_active=True)


class ServiceListView(generics.ListAPIView):
    serializer_class = ServiceSerializer

    def get_queryset(self):
        queryset = Service.objects.filter(is_active=True, organization__is_active=True)
        organization = self.request.query_params.get("organization")
        if organization and organization.isdigit():
            queryset = queryset.filter(organization_id=organization)
        return queryset