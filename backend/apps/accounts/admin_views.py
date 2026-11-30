from rest_framework import viewsets

from .admin_serializers import AdminUserSerializer
from .models import User
from .permissions import IsAdminRole


class AdminUserViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = AdminUserSerializer
    queryset = User.objects.order_by("username")
    # Пользователей не удаляем: историю талонов нужно сохранить, поэтому только блокировка.
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        queryset = super().get_queryset()
        role = self.request.query_params.get("role")
        if role in User.Role.values:
            queryset = queryset.filter(role=role)
        return queryset