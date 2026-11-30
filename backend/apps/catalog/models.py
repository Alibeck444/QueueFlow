from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class Organization(models.Model):
    """Организация или её филиал (у филиала заполнено поле parent)."""

    name = models.CharField("Название", max_length=200)
    address = models.CharField("Адрес", max_length=255, blank=True)
    parent = models.ForeignKey(
        "self",
        verbose_name="Головная организация",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="branches",
    )
    is_active = models.BooleanField("Активна", default=True)
    created_at = models.DateTimeField("Создана", auto_now_add=True)

    class Meta:
        verbose_name = "Организация"
        verbose_name_plural = "Организации"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Service(models.Model):
    """Услуга организации. Префикс используется в номере талона (A001)."""

    organization = models.ForeignKey(
        Organization,
        verbose_name="Организация",
        on_delete=models.PROTECT,
        related_name="services",
    )
    name = models.CharField("Название", max_length=150)
    prefix = models.CharField("Префикс талона", max_length=3, help_text="Например: A, B, C")
    avg_duration_minutes = models.PositiveSmallIntegerField(
        "Средняя длительность, мин",
        default=10,
        validators=[MinValueValidator(1)],
    )
    is_active = models.BooleanField("Активна", default=True)

    class Meta:
        verbose_name = "Услуга"
        verbose_name_plural = "Услуги"
        ordering = ["organization", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "prefix"], name="unique_service_prefix_per_org"
            ),
            models.UniqueConstraint(
                fields=["organization", "name"], name="unique_service_name_per_org"
            ),
        ]

    def save(self, *args, **kwargs):
        self.prefix = self.prefix.upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.organization})"


class ServiceWindow(models.Model):
    """Окно обслуживания: за ним сидит сотрудник и оно принимает ряд услуг."""

    organization = models.ForeignKey(
        Organization,
        verbose_name="Организация",
        on_delete=models.PROTECT,
        related_name="windows",
    )
    number = models.PositiveSmallIntegerField("Номер окна")
    staff = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="Сотрудник",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="windows",
        limit_choices_to={"role": "STAFF"},
    )
    services = models.ManyToManyField(
        Service, verbose_name="Услуги окна", blank=True, related_name="windows"
    )
    is_active = models.BooleanField("Активно", default=True)

    class Meta:
        verbose_name = "Окно обслуживания"
        verbose_name_plural = "Окна обслуживания"
        ordering = ["organization", "number"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "number"], name="unique_window_number_per_org"
            ),
        ]

    def __str__(self):
        return f"Окно №{self.number} ({self.organization})"