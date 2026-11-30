from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow
from apps.tickets import services
from apps.tickets.models import Ticket


class AdminApiBase(APITestCase):
    PASSWORD = "Str0ng-Pass-2026!"

    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_user("boss", "boss@example.com", "pass12345", role=User.Role.ADMIN)
        cls.staff = User.objects.create_user("clerk", "clerk@example.com", "pass12345", role=User.Role.STAFF)
        cls.visitor = User.objects.create_user("guest", "guest@example.com", "pass12345")
        cls.org = Organization.objects.create(name="Центр")
        cls.other_org = Organization.objects.create(name="Другая")
        cls.service = Service.objects.create(organization=cls.org, name="Справки", prefix="A", avg_duration_minutes=5)
        cls.foreign_service = Service.objects.create(organization=cls.other_org, name="Чужая услуга", prefix="X")

    def setUp(self):
        self.client.force_authenticate(self.admin)


class AdminPermissionTests(AdminApiBase):
    URLS = [
        "/api/admin/organizations/", "/api/admin/services/", "/api/admin/windows/",
        "/api/admin/users/", "/api/admin/stats/", "/api/admin/events/",
    ]

    def test_only_admin_has_access(self):
        for url in self.URLS:
            for user, expected in ((None, 403), (self.visitor, 403), (self.staff, 403), (self.admin, 200)):
                with self.subTest(url=url, user=getattr(user, "username", "anonymous")):
                    self.client.force_authenticate(user)
                    self.assertEqual(self.client.get(url).status_code, expected)


class AdminCatalogTests(AdminApiBase):
    def post_service(self, **overrides):
        payload = {"organization": self.org.id, "name": "Консультация", "prefix": "b", "avg_duration_minutes": 10}
        payload.update(overrides)
        return self.client.post("/api/admin/services/", payload, format="json")

    def test_service_prefix_is_uppercased(self):
        response = self.post_service()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["prefix"], "B")

    def test_duplicate_prefix_in_organization_is_rejected(self):
        self.assertEqual(self.post_service(prefix="a").status_code, 400)

    def test_prefix_must_be_letters(self):
        self.assertEqual(self.post_service(prefix="1").status_code, 400)

    def test_window_rejects_service_of_another_organization(self):
        response = self.client.post("/api/admin/windows/", {
            "organization": self.org.id, "number": 1, "services": [self.foreign_service.id],
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("services", response.data)

    def test_window_rejects_non_staff_employee(self):
        response = self.client.post("/api/admin/windows/", {
            "organization": self.org.id, "number": 1, "staff": self.visitor.id,
        }, format="json")
        self.assertEqual(response.status_code, 400)

    def test_window_is_created_with_staff_and_services(self):
        response = self.client.post("/api/admin/windows/", {
            "organization": self.org.id, "number": 1, "staff": self.staff.id, "services": [self.service.id],
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["services"], [self.service.id])

    def test_service_with_tickets_cannot_be_deleted(self):
        services.create_ticket(visitor=self.visitor, service=self.service)
        response = self.client.delete(f"/api/admin/services/{self.service.id}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(Service.objects.filter(pk=self.service.pk).exists())

    def test_unused_service_can_be_deleted(self):
        response = self.client.delete(f"/api/admin/services/{self.foreign_service.id}/")
        self.assertEqual(response.status_code, 204)

    def test_organization_cannot_be_its_own_parent(self):
        response = self.client.patch(
            f"/api/admin/organizations/{self.org.id}/", {"parent": self.org.id}, format="json"
        )
        self.assertEqual(response.status_code, 400)


class AdminUserTests(AdminApiBase):
    def test_admin_creates_staff_user(self):
        response = self.client.post("/api/admin/users/", {
            "username": "op", "email": "op@example.com", "password": self.PASSWORD, "role": "STAFF",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("password", response.data)
        user = User.objects.get(username="op")
        self.assertEqual(user.role, User.Role.STAFF)
        self.assertTrue(user.check_password(self.PASSWORD))

    def test_weak_password_is_rejected(self):
        response = self.client.post("/api/admin/users/", {
            "username": "op", "email": "op@example.com", "password": "12345678",
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username="op").exists())

    def test_admin_cannot_change_own_role(self):
        response = self.client.patch(f"/api/admin/users/{self.admin.id}/", {"role": "VISITOR"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_admin_cannot_deactivate_self(self):
        response = self.client.patch(f"/api/admin/users/{self.admin.id}/", {"is_active": False}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_deactivated_user_cannot_log_in(self):
        response = self.client.patch(f"/api/admin/users/{self.visitor.id}/", {"is_active": False}, format="json")
        self.assertEqual(response.status_code, 200)
        self.client.force_authenticate(None)
        login = self.client.post(
            "/api/auth/login/", {"identifier": "guest", "password": "pass12345"}, format="json"
        )
        self.assertEqual(login.status_code, 400)


class AdminStatsTests(AdminApiBase):
    def make_tickets(self):
        v2 = User.objects.create_user("v2", "v2@example.com", "pass12345")
        v3 = User.objects.create_user("v3", "v3@example.com", "pass12345")
        done = services.create_ticket(visitor=self.visitor, service=self.service)
        cancelled = services.create_ticket(visitor=v2, service=self.service)
        services.create_ticket(visitor=v3, service=self.service)
        now = timezone.now()
        Ticket.objects.filter(pk=done.pk).update(
            status="COMPLETED", started_at=now - timedelta(minutes=10), finished_at=now
        )
        Ticket.objects.filter(pk=cancelled.pk).update(status="CANCELLED")

    def test_totals_days_and_services(self):
        self.make_tickets()
        data = self.client.get("/api/admin/stats/").data
        totals = data["totals"]
        self.assertEqual(
            (totals["total"], totals["completed"], totals["cancelled"], totals["in_progress"]), (3, 1, 1, 1)
        )
        self.assertEqual(totals["avg_service_minutes"], 10.0)
        self.assertEqual(len(data["by_day"]), 7)
        self.assertEqual(data["by_day"][-1]["issued"], 3)
        self.assertEqual(data["by_service"], [{"name": "Справки", "count": 3}])

    def test_empty_period_has_no_average(self):
        data = self.client.get("/api/admin/stats/").data
        self.assertEqual(data["totals"]["total"], 0)
        self.assertIsNone(data["totals"]["avg_service_minutes"])

    def test_invalid_dates_are_rejected(self):
        self.assertEqual(self.client.get("/api/admin/stats/?date_from=abc").status_code, 400)
        response = self.client.get("/api/admin/stats/?date_from=2026-11-10&date_to=2026-11-01")
        self.assertEqual(response.status_code, 400)

    def test_organization_filter(self):
        self.make_tickets()
        data = self.client.get(f"/api/admin/stats/?organization={self.other_org.id}").data
        self.assertEqual(data["totals"]["total"], 0)

    def test_event_log_lists_created_event(self):
        services.create_ticket(visitor=self.visitor, service=self.service)
        data = self.client.get("/api/admin/events/").data
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["event_type"], "CREATED")
        self.assertEqual(data["results"][0]["ticket_code"], "A001")