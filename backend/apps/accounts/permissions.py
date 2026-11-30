from rest_framework.permissions import BasePermission

from .models import User


class HasRole(BasePermission):
    role = None

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == self.role)


class IsVisitor(HasRole):
    role = User.Role.VISITOR


class IsStaffRole(HasRole):
    role = User.Role.STAFF


class IsAdminRole(HasRole):
    role = User.Role.ADMIN