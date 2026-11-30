from django.test import TestCase

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow

from . import services
from .models import Ticket
from .services import QueueError


class QueueServiceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org = Organization.objects.create(name="Тест-центр")
        cls.service = Service.objects.create(
            organization=cls.org, name="Выдача справок", prefix="a", avg_duration_minutes=5
        )
        cls.other_service = Service.objects.create(
            organization=cls.org, name="Консультация", prefix="b", avg_duration_minutes=10
        )
        cls.staff = User.objects.create_user(
            "operator", "op@example.com", "pass12345", role=User.Role.STAFF
        )
        cls.window = ServiceWindow.objects.create(organization=cls.org, number=1, staff=cls.staff)
        cls.window.services.add(cls.service, cls.other_service)
        cls.v1 = User.objects.create_user("v1", "v1@example.com", "pass12345")
        cls.v2 = User.objects.create_user("v2", "v2@example.com", "pass12345")
        cls.v3 = User.objects.create_user("v3", "v3@example.com", "pass12345")

    # --- выдача ---

    def test_numbers_increment_per_service(self):
        t1 = services.create_ticket(visitor=self.v1, service=self.service)
        t2 = services.create_ticket(visitor=self.v2, service=self.service)
        self.assertEqual((t1.code, t2.code), ("A001", "A002"))

    def test_numbering_is_independent_between_services(self):
        services.create_ticket(visitor=self.v1, service=self.service)
        other = services.create_ticket(visitor=self.v2, service=self.other_service)
        self.assertEqual(other.code, "B001")

    def test_visitor_cannot_hold_two_active_tickets(self):
        services.create_ticket(visitor=self.v1, service=self.service)
        with self.assertRaises(QueueError):
            services.create_ticket(visitor=self.v1, service=self.service)
        self.assertEqual(Ticket.objects.count(), 1)

    def test_new_ticket_allowed_after_cancel(self):
        first = services.create_ticket(visitor=self.v1, service=self.service)
        services.cancel_ticket(first, actor=self.v1)
        second = services.create_ticket(visitor=self.v1, service=self.service)
        self.assertEqual(second.number, 2)

    def test_inactive_service_is_rejected(self):
        self.service.is_active = False
        self.service.save()
        with self.assertRaises(QueueError):
            services.create_ticket(visitor=self.v1, service=self.service)

    # --- статусы ---

    def test_full_service_flow_with_events(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.service)
        called = services.call_next(window=self.window, actor=self.staff)
        self.assertEqual(called.pk, ticket.pk)
        self.assertEqual(called.status, Ticket.Status.CALLED)
        self.assertEqual(called.window, self.window)
        self.assertIsNotNone(called.called_at)

        started = services.start_service(called, actor=self.staff)
        done = services.complete_service(started, actor=self.staff)
        self.assertEqual(done.status, Ticket.Status.COMPLETED)
        self.assertIsNotNone(done.finished_at)

        events = list(done.events.order_by("id").values_list("event_type", flat=True))
        self.assertEqual(events, ["CREATED", "CALLED", "STARTED", "COMPLETED"])

    def test_invalid_transition_is_rejected(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.service)
        with self.assertRaises(QueueError):
            services.complete_service(ticket, actor=self.staff)
        ticket.refresh_from_db()
        self.assertEqual(ticket.status, Ticket.Status.WAITING)

    # --- вызов ---

    def test_call_next_is_fifo(self):
        t1 = services.create_ticket(visitor=self.v1, service=self.service)
        t2 = services.create_ticket(visitor=self.v2, service=self.service)
        first = services.call_next(window=self.window, actor=self.staff)
        self.assertEqual(first.pk, t1.pk)
        services.skip_ticket(first, actor=self.staff)
        second = services.call_next(window=self.window, actor=self.staff)
        self.assertEqual(second.pk, t2.pk)

    def test_call_next_blocked_while_window_is_busy(self):
        services.create_ticket(visitor=self.v1, service=self.service)
        services.create_ticket(visitor=self.v2, service=self.service)
        services.call_next(window=self.window, actor=self.staff)
        with self.assertRaises(QueueError):
            services.call_next(window=self.window, actor=self.staff)

    def test_call_next_returns_none_when_queue_is_empty(self):
        self.assertIsNone(services.call_next(window=self.window, actor=self.staff))

    # --- информация об очереди ---

    def test_queue_info_counts_people_ahead(self):
        services.create_ticket(visitor=self.v1, service=self.service)
        services.create_ticket(visitor=self.v2, service=self.service)
        third = services.create_ticket(visitor=self.v3, service=self.service)
        info = services.get_queue_info(third)
        self.assertEqual(info["people_ahead"], 2)
        self.assertEqual(info["estimated_wait_minutes"], 10)