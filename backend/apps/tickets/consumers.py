from urllib.parse import parse_qs

from apps.accounts.models import User
from apps.accounts.wstoken import read_ws_token
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from apps.catalog.models import Organization, ServiceWindow

from .realtime import board_group, staff_group, user_group


class QueueConsumerBase(AsyncJsonWebsocketConsumer):
    """Подписывает соединение на группы и пересылает сообщения «очередь изменилась»."""

    async def get_groups(self):
        raise NotImplementedError

    async def connect(self):
        groups = await self.get_groups()
        if not groups:
            await self.close(code=4403)
            return
        self.joined = groups
        for group in groups:
            await self.channel_layer.group_add(group, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        for group in getattr(self, "joined", []):
            await self.channel_layer.group_discard(group, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None, **kwargs):
        pass  # сообщения от клиента не нужны: канал только серверный

    async def queue_changed(self, event):
        await self.send_json({"type": "queue.changed"})


class BoardConsumer(QueueConsumerBase):
    """Публичное табло: подписка на одну организацию, вход не нужен."""

    async def get_groups(self):
        org_id = self.scope["url_route"]["kwargs"]["org_id"]
        exists = await database_sync_to_async(
            Organization.objects.filter(pk=org_id, is_active=True).exists
        )()
        return [board_group(org_id)] if exists else []


class UpdatesConsumer(QueueConsumerBase):
    """Личные обновления: посетитель слушает свои талоны, сотрудник свою организацию.

    Пользователь определяется по сессии (локально, Docker) либо по короткому токену
    из ?token=... (когда сайт и backend на разных доменах)."""

    @staticmethod
    def _staff_org_ids(user):
        return set(
            ServiceWindow.objects.filter(staff=user, is_active=True).values_list(
                "organization_id", flat=True
            )
        )

    @staticmethod
    def _active_user(uid):
        return User.objects.filter(pk=uid, is_active=True).first()

    async def _current_user(self):
        user = self.scope.get("user")
        if user is not None and user.is_authenticated:
            return user
        query = parse_qs(self.scope.get("query_string", b"").decode())
        token = (query.get("token") or [""])[0]
        uid = read_ws_token(token) if token else None
        if uid is None:
            return None
        return await database_sync_to_async(self._active_user)(uid)

    async def get_groups(self):
        user = await self._current_user()
        if user is None:
            return []
        groups = [user_group(user.id)]
        if user.role == "STAFF":
            org_ids = await database_sync_to_async(self._staff_org_ids)(user)
            groups += [staff_group(org_id) for org_id in org_ids]
        return groups