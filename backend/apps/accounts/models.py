from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Пользователь системы. Роль определяет, что ему доступно."""

    class Role(models.TextChoices):
        VISITOR = "VISITOR", "Посетитель"
        STAFF = "STAFF", "Сотрудник"
        ADMIN = "ADMIN", "Администратор"

    email = models.EmailField("Email", unique=True)
    role = models.CharField("Роль", max_length=10, choices=Role.choices, default=Role.VISITOR)

    def save(self, *args, **kwargs):
        if self.is_superuser:
            self.role = self.Role.ADMIN
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.username} ({self.get_role_display()})"