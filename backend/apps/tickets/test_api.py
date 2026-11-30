from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow
from apps.tickets import services


class AuthApiTests(APITestCase):
    PASSWORD = "Str0ng-Pass-2026!"

    def test_register_creates_visitor_even_if_role_is_sent(self):
        response = self.client.post("/api/auth/register/", {
            "username": "newbie", "email": "newbie@example.com",
            "password": self.PASSWORD, "password_confirm": self.PASSWORD,
            "role": "ADMIN",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(User.objects.get(username="newbie").role, User.Role.VISITOR)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)

    def test_register_rejects_password_mismatch(self):
        response = self.client.post("/api/auth/register/", {
            "username": "newbie", "email": "newbie@example.com",
            "password": self.PASSWORD, "password_confirm": "other",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username="newbie").exists())

    def test_login_by_username_and_by_email(self):
        User.objects.create_user("vis", "vis@example.com", "pass12345")
        for identifier in ("vis", "VIS@example.com"):
            self.client.logout()
            response = self.client.post(
                "/api/auth/login/", {"identifier": identifier, "password": "pass12345"}, format="json"
            )
            self.assertEqual(response.status_code, 200, identifier)

    def test_login_with_wrong_password_fails(self):
        User.objects.create_user("vis", "vis@example.com", "pass12345")
        response = self.client.post(
            "/api/auth/login/", {"identifier": "vis", "password": "wrong"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 403)

    def test_logout_ends_session(self):
        User.objects.create_user("vis", "vis@example.com", "pass12345")
        self.client.post("/api/auth/login/", {"identifier": "vis", "password": "pass12345"}, format="json")
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 403)

    def test_superuser_gets_admin_role(self):
        root = User.objects.create_superuser("root", "root@example.com", "pass12345")
        self.assertEqual(root.role, User.Role.ADMIN)


class TicketApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org = Organization.objects.create(name="Тест-центр")
        cls.service = Service.objects.create(organization=cls.org, name="Справки", prefix="a")
        cls.visitor = User.objects.create_user("visitor", "visitor@example.com", "pass12345")
        cls.other_visitor = User.objects.create_user("other", "other@example.com", "pass12345")
        cls.staff = User.objects.create_user("staff1", "s1@example.com", "pass12345", role=User.Role.STAFF)
        cls.other_staff = User.objects.create_user("staff2", "s2@example.com", "pass12345", role=User.Role.STAFF)
        cls.window = ServiceWindow.objects.create(organization=cls.org, number=1, staff=cls.staff)
        cls.window.services.add(cls.service)
        cls.other_window = ServiceWindow.objects.create(organization=cls.org, number=2, staff=cls.other_staff)
        cls.other_window.services.add(cls.service)

    def get_ticket(self, user=None):
        self.client.force_authenticate(user or self.visitor)
        response = self.client.post("/api/tickets/", {"service": self.service.id}, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data

    def test_anonymous_cannot_use_tickets(self):
        self.assertEqual(self.client.post("/api/tickets/", {"service": self.service.id}).status_code, 403)

    def test_visitor_gets_ticket(self):
        data = self.get_ticket()
        self.assertEqual(data["code"], "A001")
        self.assertEqual(data["status"], "WAITING")

    def test_second_active_ticket_is_rejected(self):
        self.get_ticket()
        response = self.client.post("/api/tickets/", {"service": self.service.id}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("detail", response.data)

    def test_list_scopes_split_active_and_history(self):
        first = services.create_ticket(visitor=self.visitor, service=self.service)
        services.cancel_ticket(first, actor=self.visitor)
        services.create_ticket(visitor=self.visitor, service=self.service)
        self.client.force_authenticate(self.visitor)
        self.assertEqual(len(self.client.get("/api/tickets/?scope=active").data), 1)
        self.assertEqual(len(self.client.get("/api/tickets/?scope=history").data), 1)

    def test_visitor_cannot_see_or_cancel_foreign_ticket(self):
        data = self.get_ticket()
        self.client.force_authenticate(self.other_visitor)
        self.assertEqual(self.client.get(f"/api/tickets/{data['id']}/").status_code, 404)
        self.assertEqual(self.client.post(f"/api/tickets/{data['id']}/cancel/").status_code, 404)

    def test_visitor_cancels_own_ticket(self):
        data = self.get_ticket()
        response = self.client.post(f"/api/tickets/{data['id']}/cancel/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "CANCELLED")

    def test_visitor_cannot_use_staff_endpoints(self):
        self.client.force_authenticate(self.visitor)
        self.assertEqual(self.client.get("/api/staff/window/").status_code, 403)
        self.assertEqual(self.client.post("/api/staff/call-next/").status_code, 403)

    def test_staff_cannot_use_visitor_endpoints(self):
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.post("/api/tickets/", {"service": self.service.id}).status_code, 403)

    def test_staff_full_flow(self):
        data = self.get_ticket()
        self.client.force_authenticate(self.staff)
        called = self.client.post("/api/staff/call-next/")
        self.assertEqual(called.data["ticket"]["status"], "CALLED")
        self.assertEqual(called.data["ticket"]["window_number"], 1)
        for action, expected in (("start", "SERVING"), ("complete", "COMPLETED")):
            response = self.client.post(f"/api/staff/tickets/{data['id']}/{action}/")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data["status"], expected)

    def test_call_next_on_empty_queue(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post("/api/staff/call-next/")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.data["ticket"])

    def test_staff_cannot_touch_ticket_of_another_window(self):
        data = self.get_ticket()
        self.client.force_authenticate(self.staff)
        self.client.post("/api/staff/call-next/")
        self.client.force_authenticate(self.other_staff)
        self.assertEqual(self.client.post(f"/api/staff/tickets/{data['id']}/start/").status_code, 404)

    def test_invalid_transition_returns_400(self):
        data = self.get_ticket()
        self.client.force_authenticate(self.staff)
        self.client.post("/api/staff/call-next/")
        response = self.client.post(f"/api/staff/tickets/{data['id']}/complete/")  # CALLED → COMPLETED нельзя
        self.assertEqual(response.status_code, 400)