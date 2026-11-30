from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow
from apps.tickets import services


class BoardApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org = Organization.objects.create(name="Центр")
        cls.service = Service.objects.create(organization=cls.org, name="Справки", prefix="a")
        cls.staff = User.objects.create_user("st", "st@example.com", "pass12345", role=User.Role.STAFF)
        cls.window = ServiceWindow.objects.create(organization=cls.org, number=2, staff=cls.staff)
        cls.window.services.add(cls.service)
        cls.v1 = User.objects.create_user("secret_name", "v1@example.com", "pass12345")
        cls.v2 = User.objects.create_user("v2", "v2@example.com", "pass12345")

    def test_board_is_public_and_shows_called_and_waiting(self):
        services.create_ticket(visitor=self.v1, service=self.service)
        services.create_ticket(visitor=self.v2, service=self.service)
        services.call_next(window=self.window, actor=self.staff)

        response = self.client.get(f"/api/board/{self.org.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["now"][0]["code"], "A001")
        self.assertEqual(response.data["now"][0]["window_number"], 2)
        self.assertEqual([t["code"] for t in response.data["waiting"]], ["A002"])

    def test_board_does_not_leak_visitor_data(self):
        services.create_ticket(visitor=self.v1, service=self.service)
        response = self.client.get(f"/api/board/{self.org.id}/")
        self.assertNotIn("secret_name", response.content.decode())

    def test_board_ignores_other_organizations(self):
        other = Organization.objects.create(name="Другая")
        response = self.client.get(f"/api/board/{other.id}/")
        self.assertEqual(response.data["now"], [])
        self.assertEqual(response.data["waiting"], [])

    def test_unknown_organization_returns_404(self):
        self.assertEqual(self.client.get("/api/board/99999/").status_code, 404)


class SeedDemoTests(APITestCase):
    @override_settings(DEBUG=True)
    def test_seed_is_idempotent(self):
        call_command("seed_demo", verbosity=0)
        call_command("seed_demo", verbosity=0)
        self.assertEqual(Organization.objects.count(), 3)
        self.assertEqual(Service.objects.filter(organization__name="Центр обслуживания №1").count(), 5)
        self.assertEqual(ServiceWindow.objects.count(), 8)
        self.assertEqual(User.objects.filter(username__startswith="demo_staff").count(), 8)
        self.assertEqual(User.objects.filter(username__startswith="visitor").count(), 20)

class OverviewApiTests(APITestCase):
    def test_overview_is_public_and_counts_only_active(self):
        org = Organization.objects.create(name="Центр")
        Service.objects.create(organization=org, name="Справки", prefix="A")
        Service.objects.create(organization=org, name="Скрытая", prefix="B", is_active=False)
        ServiceWindow.objects.create(organization=org, number=1)

        response = self.client.get("/api/public/overview/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["services_count"], 1)
        self.assertEqual(response.data["windows_count"], 1)
        self.assertEqual(response.data["service_names"], ["Справки"])
        self.assertIsNone(response.data["avg_wait_minutes"])