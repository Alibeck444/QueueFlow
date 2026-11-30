"""Уведомления в реальном времени: сообщаем клиентам, что очередь изменилась."""

import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

logger = logging.getLogger(__name__)

EVENT = {"type": "queue.changed"}


def board_group(org_id):
    return f"board_{org_id}"


def staff_group(org_id):
    return f"staff_{org_id}"


def user_group(user_id):
    return f"user_{user_id}"


def _send(groups):
    layer = get_channel_layer()
    if layer is None:
        return
    for group in groups:
        try:
            async_to_sync(layer.group_send)(group, dict(EVENT))
        except Exception:
            # Сбой уведомления не должен ломать выдачу талона: клиенты всё равно опрашивают сервер.
            logger.exception("Не удалось отправить уведомление в группу %s", group)


def notify_ticket_changed(ticket):
    """Отправляет уведомление после успешной фиксации транзакции."""
    org_id = ticket.service.organization_id
    groups = {board_group(org_id), staff_group(org_id), user_group(ticket.visitor_id)}
    transaction.on_commit(lambda: _send(groups))