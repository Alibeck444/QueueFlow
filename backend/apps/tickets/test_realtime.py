from types import SimpleNamespace
from unittest import mock
from apps.accounts.wstoken import make_ws_token
from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from channels.routing import URLRouter
from channels.testing import WebsocketCommunicator
from django.contrib.auth.models import AnonymousUser
from django.test import TestCase, TransactionTestCase

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow

from . import services
from .realtime import board_group, staff_group, user_group
from .routing import websocket_urlpatterns


def make_world():
    org = Organization.objects.create(name="Центр")
    service = Service.objects.create(organization=org, name="Справки", prefix="a")
    staff = User.objects.create_user("st", "st@example.com", "pass12345", role=User.Role.STAFF)
    window = ServiceWindow.objects.create(organization=org, number=1, staff=staff)
    window.services.add(service)
    visitor = User.objects.create_user("vis", "vis@example.com", "pass12345")
    return SimpleNamespace(org=org, service=service, staff=staff, window=window, visitor=visitor)


class NotifyTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.world = make_world()

    def expected_groups(self):
        w = self.world
        return {board_group(w.org.id), staff_group(w.org.id), user_group(w.visitor.id)}

    def test_creating_ticket_notifies_board_staff_and_visitor(self):
        w = self.world
        with mock.patch("apps.tickets.realtime._send") as send:
            with self.captureOnCommitCallbacks(execute=True):
                services.create_ticket(visitor=w.visitor, service=w.service)
        send.assert_called_once_with(self.expected_groups())

    def test_calling_ticket_notifies_again(self):
        w = self.world
        services.create_ticket(visitor=w.visitor, service=w.service)
        with mock.patch("apps.tickets.realtime._send") as send:
            with self.captureOnCommitCallbacks(execute=True):
                services.call_next(window=w.window, actor=w.staff)
        send.assert_called_once_with(self.expected_groups())


def app_for(user=None):
    """Вместо сессии подставляем пользователя прямо в scope."""
    router = URLRouter(websocket_urlpatterns)

    async def app(scope, receive, send):
        scope["user"] = user if user is not None else AnonymousUser()
        await router(scope, receive, send)

    return app


class ConsumerTests(TransactionTestCase):
    def setUp(self):
        self.world = make_world()

    async def open(self, path, user=None):
        communicator = WebsocketCommunicator(app_for(user), path)
        connected, _ = await communicator.connect()
        return communicator, connected

    async def test_board_receives_queue_changes(self):
        org = self.world.org
        communicator, connected = await self.open(f"/ws/board/{org.id}/")
        self.assertTrue(connected)
        await get_channel_layer().group_send(board_group(org.id), {"type": "queue.changed"})
        self.assertEqual(await communicator.receive_json_from(), {"type": "queue.changed"})
        await communicator.disconnect()

    async def test_board_rejects_unknown_organization(self):
        _, connected = await self.open("/ws/board/99999/")
        self.assertFalse(connected)

    async def test_updates_reject_anonymous_user(self):
        _, connected = await self.open("/ws/updates/")
        self.assertFalse(connected)

    async def test_visitor_receives_own_updates(self):
        visitor = self.world.visitor
        communicator, connected = await self.open("/ws/updates/", user=visitor)
        self.assertTrue(connected)
        await get_channel_layer().group_send(user_group(visitor.id), {"type": "queue.changed"})
        self.assertEqual(await communicator.receive_json_from(), {"type": "queue.changed"})
        await communicator.disconnect()

    async def test_staff_receives_organization_updates(self):
        w = self.world
        communicator, connected = await self.open("/ws/updates/", user=w.staff)
        self.assertTrue(connected)
        await get_channel_layer().group_send(staff_group(w.org.id), {"type": "queue.changed"})
        self.assertEqual(await communicator.receive_json_from(), {"type": "queue.changed"})
        await communicator.disconnect()

    async def test_ticket_creation_reaches_board_end_to_end(self):
        w = self.world
        communicator, connected = await self.open(f"/ws/board/{w.org.id}/")
        self.assertTrue(connected)
        await database_sync_to_async(services.create_ticket)(visitor=w.visitor, service=w.service)
        self.assertEqual(await communicator.receive_json_from(), {"type": "queue.changed"})
        await communicator.disconnect()

    async def test_visitor_connects_with_valid_token(self):
        visitor = self.world.visitor
        token = make_ws_token(visitor)
        communicator, connected = await self.open(f"/ws/updates/?token={token}")
        self.assertTrue(connected)
        await get_channel_layer().group_send(user_group(visitor.id), {"type": "queue.changed"})
        self.assertEqual(await communicator.receive_json_from(), {"type": "queue.changed"})
        await communicator.disconnect()

    async def test_garbage_token_is_rejected(self):
        _, connected = await self.open("/ws/updates/?token=garbage")
        self.assertFalse(connected)

    async def test_token_of_blocked_user_is_rejected(self):
        visitor = self.world.visitor
        token = make_ws_token(visitor)
        await database_sync_to_async(User.objects.filter(pk=visitor.pk).update)(is_active=False)
        _, connected = await self.open(f"/ws/updates/?token={token}")
        self.assertFalse(connected)