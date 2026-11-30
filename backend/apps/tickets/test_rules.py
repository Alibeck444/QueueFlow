from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow
from apps.tickets import services
from apps.tickets.models import QueueEvent, Ticket


class RulesBase(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org = Organization.objects.create(name="Центр")
        cls.served = Service.objects.create(organization=cls.org, name="Справки", prefix="a")
        cls.not_served = Service.objects.create(organization=cls.org, name="Консультация", prefix="b")
        cls.staff = User.objects.create_user("st", "st@example.com", "pass12345", role=User.Role.STAFF)
        cls.window = ServiceWindow.objects.create(organization=cls.org, number=1, staff=cls.staff)
        cls.window.services.add(cls.served)  # окно обслуживает только «Справки»
        cls.v1 = User.objects.create_user("v1", "v1@example.com", "pass12345")
        cls.v2 = User.objects.create_user("v2", "v2@example.com", "pass12345")

    def staff_client(self):
        self.client.force_authenticate(self.staff)
        return self.client


class CancelAndCallRulesTests(RulesBase):
    def test_cancel_is_rejected_for_serving_and_completed_tickets(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.served)
        called = services.call_next(window=self.window, actor=self.staff)
        services.start_service(called, actor=self.staff)
        self.client.force_authenticate(self.v1)
        url = f"/api/tickets/{ticket.id}/cancel/"

        self.assertEqual(self.client.post(url).status_code, 400)  # идёт обслуживание
        ticket.refresh_from_db()
        self.assertEqual(ticket.status, Ticket.Status.SERVING)

        services.complete_service(ticket, actor=self.staff)
        self.assertEqual(self.client.post(url).status_code, 400)  # уже завершён

    def test_cancelling_twice_returns_400(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.served)
        self.client.force_authenticate(self.v1)
        url = f"/api/tickets/{ticket.id}/cancel/"
        self.assertEqual(self.client.post(url).status_code, 200)
        self.assertEqual(self.client.post(url).status_code, 400)

    def test_call_next_takes_only_services_of_the_window(self):
        services.create_ticket(visitor=self.v1, service=self.not_served)  # B001: окно его не принимает
        client = self.staff_client()
        response = client.post("/api/staff/call-next/")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["ticket"])
        self.assertEqual(Ticket.objects.get().status, Ticket.Status.WAITING)

        services.create_ticket(visitor=self.v2, service=self.served)
        response = client.post("/api/staff/call-next/")
        self.assertEqual(response.data["ticket"]["code"], "A001")

    def test_completing_via_api_writes_queue_events(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.served)
        client = self.staff_client()
        client.post("/api/staff/call-next/")
        client.post(f"/api/staff/tickets/{ticket.id}/start/")
        client.post(f"/api/staff/tickets/{ticket.id}/complete/")
        events = list(
            QueueEvent.objects.filter(ticket=ticket)
            .order_by("id")
            .values_list("event_type", "actor__username")
        )
        self.assertEqual(
            events,
            [("CREATED", "v1"), ("CALLED", "st"), ("STARTED", "st"), ("COMPLETED", "st")],
        )


class RecallTests(RulesBase):
    def call_and_skip(self, client, ticket):
        client.post("/api/staff/call-next/")
        return client.post(f"/api/staff/tickets/{ticket.id}/skip/")

    def test_skipped_ticket_can_be_recalled_only_once(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.served)
        client = self.staff_client()
        self.call_and_skip(client, ticket)

        response = client.post(f"/api/staff/tickets/{ticket.id}/recall/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "CALLED")

        client.post(f"/api/staff/tickets/{ticket.id}/skip/")
        response = client.post(f"/api/staff/tickets/{ticket.id}/recall/")  # второй повторный вызов
        self.assertEqual(response.status_code, 400)

    def test_only_skipped_ticket_can_be_recalled(self):
        ticket = services.create_ticket(visitor=self.v1, service=self.served)
        client = self.staff_client()
        client.post("/api/staff/call-next/")  # талон вызван, но не пропущен
        response = client.post(f"/api/staff/tickets/{ticket.id}/recall/")
        self.assertEqual(response.status_code, 400)

    def test_recall_is_blocked_while_window_is_busy(self):
        first = services.create_ticket(visitor=self.v1, service=self.served)
        services.create_ticket(visitor=self.v2, service=self.served)
        client = self.staff_client()
        self.call_and_skip(client, first)
        client.post("/api/staff/call-next/")  # окно занято вторым талоном
        response = client.post(f"/api/staff/tickets/{first.id}/recall/")
        self.assertEqual(response.status_code, 400)

    def test_staff_window_lists_skipped_and_finished_tickets(self):
        first = services.create_ticket(visitor=self.v1, service=self.served)
        second = services.create_ticket(visitor=self.v2, service=self.served)
        client = self.staff_client()
        self.call_and_skip(client, first)
        client.post("/api/staff/call-next/")
        client.post(f"/api/staff/tickets/{second.id}/start/")
        client.post(f"/api/staff/tickets/{second.id}/complete/")

        data = client.get("/api/staff/window/").data
        self.assertEqual([t["code"] for t in data["skipped"]], ["A001"])
        self.assertEqual([t["code"] for t in data["history"]], ["A002"])


class CsrfTests(RulesBase):
    def test_login_requires_csrf_token(self):
        client = APIClient(enforce_csrf_checks=True)
        body = {"identifier": "v1", "password": "pass12345"}
        self.assertEqual(client.post("/api/auth/login/", body, format="json").status_code, 403)

        client.get("/api/auth/csrf/")  # выдаёт cookie csrftoken
        token = client.cookies["csrftoken"].value
        response = client.post("/api/auth/login/", body, format="json", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 200)

    def test_session_user_needs_csrf_token_to_create_ticket(self):
        client = APIClient(enforce_csrf_checks=True)
        client.login(username="v1", password="pass12345")
        response = client.post("/api/tickets/", {"service": self.served.id}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(Ticket.objects.count(), 0)