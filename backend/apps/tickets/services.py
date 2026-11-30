"""Бизнес-логика очереди: выдача талонов, вызов, смена статусов."""

from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from apps.catalog.models import Service

from .models import QueueEvent, Ticket
from .realtime import notify_ticket_changed

ACTIVE_STATUSES = (Ticket.Status.WAITING, Ticket.Status.CALLED, Ticket.Status.SERVING)
MAX_ISSUE_ATTEMPTS = 5

# Какое событие записывается при переходе в статус.
STATUS_TO_EVENT = {
    Ticket.Status.CALLED: QueueEvent.EventType.CALLED,
    Ticket.Status.SERVING: QueueEvent.EventType.STARTED,
    Ticket.Status.COMPLETED: QueueEvent.EventType.COMPLETED,
    Ticket.Status.CANCELLED: QueueEvent.EventType.CANCELLED,
    Ticket.Status.SKIPPED: QueueEvent.EventType.SKIPPED,
}

# В какое поле времени пишем момент перехода.
STATUS_TO_TIMESTAMP = {
    Ticket.Status.CALLED: "called_at",
    Ticket.Status.SERVING: "started_at",
    Ticket.Status.COMPLETED: "finished_at",
}


class QueueError(Exception):
    """Нарушено правило очереди. Текст безопасно показывать пользователю."""


# ---------- Выдача талона ----------

def _has_active_ticket(visitor, service):
    return Ticket.objects.filter(
        visitor=visitor, service=service, status__in=ACTIVE_STATUSES
    ).exists()


def create_ticket(*, visitor, service):
    """Выдаёт талон посетителю. Номер = следующий за день по этой услуге."""
    if not (service.is_active and service.organization.is_active):
        raise QueueError("Эта услуга сейчас недоступна.")

    for _ in range(MAX_ISSUE_ATTEMPTS):
        try:
            with transaction.atomic():
                # Блокируем строку услуги, чтобы номера выдавались по очереди
                # (в PostgreSQL блокировка работает, SQLite её игнорирует).
                Service.objects.select_for_update().get(pk=service.pk)

                if _has_active_ticket(visitor, service):
                    raise QueueError("У вас уже есть активный талон на эту услугу.")

                today = timezone.localdate()
                last = Ticket.objects.filter(service=service, date=today).aggregate(
                    m=Max("number")
                )["m"]
                ticket = Ticket.objects.create(
                    service=service, visitor=visitor, date=today, number=(last or 0) + 1
                )
                QueueEvent.objects.create(
                    ticket=ticket, event_type=QueueEvent.EventType.CREATED, actor=visitor
                )
                notify_ticket_changed(ticket)
                return ticket
        except IntegrityError:
            # Два запроса одновременно взяли один номер, либо сработало
            # ограничение «один активный талон». Различаем и повторяем.
            if _has_active_ticket(visitor, service):
                raise QueueError("У вас уже есть активный талон на эту услугу.")
    raise QueueError("Не удалось выдать талон. Попробуйте ещё раз.")


# ---------- Смена статусов ----------

def _apply_transition(ticket, new_status, actor, window=None):
    """Меняет статус заблокированного талона и пишет событие."""
    if not ticket.can_transition_to(new_status):
        raise QueueError(
            f"Талон {ticket.code}: нельзя перейти из статуса "
            f"«{ticket.get_status_display()}» в «{Ticket.Status(new_status).label}»."
        )
    fields = ["status"]
    ticket.status = new_status
    if window is not None:
        ticket.window = window
        fields.append("window")
    timestamp_field = STATUS_TO_TIMESTAMP.get(new_status)
    if timestamp_field:
        setattr(ticket, timestamp_field, timezone.now())
        fields.append(timestamp_field)
    ticket.save(update_fields=fields)
    QueueEvent.objects.create(
        ticket=ticket, event_type=STATUS_TO_EVENT[new_status], actor=actor
    )
    notify_ticket_changed(ticket)
    return ticket


def _transition(ticket, new_status, actor):
    with transaction.atomic():
        # Перечитываем талон с блокировкой: статус мог измениться с момента загрузки.
        locked = Ticket.objects.select_for_update().get(pk=ticket.pk)
        return _apply_transition(locked, new_status, actor)


def cancel_ticket(ticket, *, actor):
    return _transition(ticket, Ticket.Status.CANCELLED, actor)


def start_service(ticket, *, actor):
    return _transition(ticket, Ticket.Status.SERVING, actor)


def complete_service(ticket, *, actor):
    return _transition(ticket, Ticket.Status.COMPLETED, actor)


def skip_ticket(ticket, *, actor):
    return _transition(ticket, Ticket.Status.SKIPPED, actor)


MAX_CALLS_PER_TICKET = 2  # первый вызов и один повторный


def recall_ticket(ticket, *, actor):
    """Повторный вызов пропущенного талона.

    Правила: только сегодня, не более одного повторного вызова,
    только в то окно, где талон пропустили, и только если окно свободно.
    """
    with transaction.atomic():
        locked = Ticket.objects.select_for_update().get(pk=ticket.pk)
        if locked.status != Ticket.Status.SKIPPED:
            raise QueueError("Повторно вызвать можно только пропущенный талон.")
        window = locked.window
        if window is None or not window.is_active:
            raise QueueError("Окно, где пропустили талон, сейчас не работает.")
        today = timezone.localdate()
        if locked.date != today:
            raise QueueError("Повторно вызвать можно только талон за сегодня.")
        calls = QueueEvent.objects.filter(
            ticket=locked, event_type=QueueEvent.EventType.CALLED
        ).count()
        if calls >= MAX_CALLS_PER_TICKET:
            raise QueueError("Талон уже вызывали повторно.")
        busy = Ticket.objects.filter(
            window=window, date=today,
            status__in=[Ticket.Status.CALLED, Ticket.Status.SERVING],
        ).first()
        if busy:
            raise QueueError(f"Сначала завершите или пропустите талон {busy.code}.")
        return _apply_transition(locked, Ticket.Status.CALLED, actor, window=window)


def call_next(*, window, actor):
    """Вызывает в окно самый ранний ожидающий талон. Нет талонов: вернёт None."""
    if not window.is_active:
        raise QueueError("Это окно не работает.")

    today = timezone.localdate()
    with transaction.atomic():
        busy = Ticket.objects.filter(
            window=window,
            date=today,
            status__in=[Ticket.Status.CALLED, Ticket.Status.SERVING],
        ).first()
        if busy:
            raise QueueError(f"Сначала завершите или пропустите талон {busy.code}.")

        ticket = (
            Ticket.objects.select_for_update()
            .filter(
                service__in=window.services.all(),
                date=today,
                status=Ticket.Status.WAITING,
            )
            .order_by("created_at", "id")
            .first()
        )
        if ticket is None:
            return None
        return _apply_transition(ticket, Ticket.Status.CALLED, actor, window=window)


# ---------- Информация для посетителя ----------

def get_queue_info(ticket):
    """Сколько людей впереди и примерное время ожидания (для ожидающего талона)."""
    if ticket.status != Ticket.Status.WAITING:
        return {"people_ahead": None, "estimated_wait_minutes": None}
    ahead = Ticket.objects.filter(
        service=ticket.service,
        date=ticket.date,
        status=Ticket.Status.WAITING,
        number__lt=ticket.number,
    ).count()
    return {
        "people_ahead": ahead,
        "estimated_wait_minutes": ahead * ticket.service.avg_duration_minutes,
    }