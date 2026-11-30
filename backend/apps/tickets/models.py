from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.catalog.models import Service, ServiceWindow


class Ticket(models.Model):
    """Электронный талон."""

    class Status(models.TextChoices):
        WAITING = "WAITING", "Ожидает"
        CALLED = "CALLED", "Вызван"
        SERVING = "SERVING", "Обслуживается"
        COMPLETED = "COMPLETED", "Завершён"
        CANCELLED = "CANCELLED", "Отменён"
        SKIPPED = "SKIPPED", "Пропущен"

    # Допустимые переходы между статусами (всё остальное запрещено).
    ALLOWED_TRANSITIONS = {
        "WAITING": ["CALLED", "CANCELLED"],
        "CALLED": ["SERVING", "SKIPPED", "CANCELLED"],
        "SERVING": ["COMPLETED"],
        "SKIPPED": ["CALLED"],
        "COMPLETED": [],
        "CANCELLED": [],
    }

    service = models.ForeignKey(
        Service, verbose_name="Услуга", on_delete=models.PROTECT, related_name="tickets"
    )
    visitor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="Посетитель",
        on_delete=models.PROTECT,
        related_name="tickets",
    )
    window = models.ForeignKey(
        ServiceWindow,
        verbose_name="Окно",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="tickets",
    )
    date = models.DateField("Дата", default=timezone.localdate)
    number = models.PositiveIntegerField("Порядковый номер за день")
    status = models.CharField(
        "Статус", max_length=10, choices=Status.choices, default=Status.WAITING
    )
    created_at = models.DateTimeField("Создан", auto_now_add=True)
    called_at = models.DateTimeField("Вызван", null=True, blank=True)
    started_at = models.DateTimeField("Начало обслуживания", null=True, blank=True)
    finished_at = models.DateTimeField("Конец обслуживания", null=True, blank=True)

    class Meta:
        verbose_name = "Талон"
        verbose_name_plural = "Талоны"
        ordering = ["created_at"]
        constraints = [
            # Номер уникален в рамках услуги и дня.
            models.UniqueConstraint(
                fields=["service", "date", "number"], name="unique_ticket_number_per_service_day"
            ),
            # У посетителя не может быть двух активных талонов на одну услугу.
            models.UniqueConstraint(
                fields=["visitor", "service"],
                condition=Q(status__in=["WAITING", "CALLED", "SERVING"]),
                name="one_active_ticket_per_visitor_service",
            ),
        ]
        indexes = [
            models.Index(fields=["service", "date", "status"]),
            models.Index(fields=["visitor", "-created_at"]),
        ]

    @property
    def code(self):
        """Читаемый номер талона, например A032."""
        return f"{self.service.prefix}{self.number:03d}"

    def can_transition_to(self, new_status):
        return new_status in self.ALLOWED_TRANSITIONS.get(self.status, [])

    def __str__(self):
        return f"{self.code} ({self.get_status_display()})"


class QueueEvent(models.Model):
    """История событий талона (журнал действий)."""

    class EventType(models.TextChoices):
        CREATED = "CREATED", "Создан"
        CALLED = "CALLED", "Вызван"
        STARTED = "STARTED", "Начато обслуживание"
        COMPLETED = "COMPLETED", "Завершён"
        CANCELLED = "CANCELLED", "Отменён"
        SKIPPED = "SKIPPED", "Пропущен"

    ticket = models.ForeignKey(
        Ticket, verbose_name="Талон", on_delete=models.CASCADE, related_name="events"
    )
    event_type = models.CharField("Событие", max_length=10, choices=EventType.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="Кто выполнил",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="queue_events",
    )
    created_at = models.DateTimeField("Время", auto_now_add=True)

    class Meta:
        verbose_name = "Событие очереди"
        verbose_name_plural = "События очереди"
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.ticket} — {self.get_event_type_display()}"