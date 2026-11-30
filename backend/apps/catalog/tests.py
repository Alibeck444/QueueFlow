import os
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Organization, Service
from apps.tickets.models import QueueEvent, Ticket


class SeedDemoCommandTests(TestCase):
    @override_settings(DEBUG=True)
    def test_history_is_created_once_and_never_for_today(self):
        call_command("seed_demo", "--history", "--days", "7", verbosity=0)
        first = Ticket.objects.count()
        self.assertGreater(first, 0)

        call_command("seed_demo", "--history", "--days", "7", verbosity=0)
        self.assertEqual(Ticket.objects.count(), first)  # повторный запуск не дублирует

        self.assertFalse(Ticket.objects.filter(date=timezone.localdate()).exists())
        self.assertTrue(QueueEvent.objects.filter(event_type="COMPLETED").exists())

    @override_settings(DEBUG=True)
    def test_live_seed_creates_todays_queue_once(self):
        call_command("seed_demo", "--live", verbosity=0)
        waiting = Ticket.objects.filter(date=timezone.localdate(), status="WAITING")
        self.assertGreater(waiting.count(), 0)
        first = Ticket.objects.count()

        call_command("seed_demo", "--live", verbosity=0)
        self.assertEqual(Ticket.objects.count(), first)

    @override_settings(DEBUG=True)
    def test_refresh_rebuilds_demo_tickets_but_keeps_real_users_data(self):
        call_command("seed_demo", "--history", "--days", "3", verbosity=0)
        real = User.objects.create_user("real", "real@example.com", "pass12345")
        real_ticket = Ticket.objects.create(service=Service.objects.first(), visitor=real, number=99)

        call_command("seed_demo", "--history", "--days", "3", "--refresh", verbosity=0)
        self.assertTrue(Ticket.objects.filter(pk=real_ticket.pk).exists())
        self.assertTrue(Ticket.objects.filter(date__lt=timezone.localdate()).exists())

    @override_settings(DEBUG=False)
    def test_seed_is_refused_in_production_without_demo_mode(self):
        with mock.patch.dict(os.environ):
            os.environ.pop("DEMO_MODE", None)
            with self.assertRaises(CommandError):
                call_command("seed_demo", verbosity=0)

    @override_settings(DEBUG=False)
    def test_demo_mode_allows_seed_in_production(self):
        with mock.patch.dict(os.environ, {"DEMO_MODE": "1"}):
            call_command("seed_demo", verbosity=0)
        self.assertEqual(Organization.objects.count(), 3)