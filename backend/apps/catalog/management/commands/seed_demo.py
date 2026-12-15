import os
import random
from contextlib import contextmanager
from datetime import datetime, time, timedelta

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Organization, Service, ServiceWindow
from apps.tickets.models import QueueEvent, Ticket

DEMO_PASSWORD = "Demo-Pass-2026!"

ORGANIZATIONS = [
    {
        "name": "Центр обслуживания №1",
        "address": "г. Бишкек, ул. Ленина, 123",
        "parent": None,
        "daily": 55,
        "services": [
            ("Выдача справок", "A", 15), ("Регистрация документов", "B", 20),
            ("Консультация", "C", 10), ("Другие услуги", "D", 10), ("Кассовые операции", "E", 8),
        ],
        "windows": {1: ["A", "B"], 2: ["A", "C", "E"], 3: ["B", "C", "D"], 4: ["D", "E"]},
        "staff": ["demo_staff1", "demo_staff2", "demo_staff3", "demo_staff4"],
    },
    {
        "name": "Филиал «Октябрьский»",
        "address": "г. Бишкек, ул. Токтогула, 45",
        "parent": "Центр обслуживания №1",
        "daily": 35,
        "services": [("Выдача справок", "A", 15), ("Регистрация документов", "B", 20), ("Консультация", "C", 10)],
        "windows": {1: ["A", "B"], 2: ["A", "C"]},
        "staff": ["demo_staff5", "demo_staff6"],
    },
    {
        "name": "Филиал «Первомайский»",
        "address": "г. Бишкек, пр. Чуй, 210",
        "parent": "Центр обслуживания №1",
        "daily": 30,
        "services": [("Выдача справок", "A", 15), ("Консультация", "C", 10), ("Кассовые операции", "E", 8)],
        "windows": {1: ["A", "E"], 2: ["A", "C"]},
        "staff": ["demo_staff7", "demo_staff8"],
    },
]

STAFF_NAMES = [
    "Айгуль Сыдыкова", "Бакыт Токтомушев", "Нурлан Асанов", "Чолпон Эсенова",
    "Эрлан Джумабаев", "Гульмира Орозова", "Тимур Касымов", "Айнура Турдубаева",
]
VISITOR_NAMES = [
    "Мээрим Абдыкадырова", "Алексей Смирнов", "Динара Жумабекова", "Руслан Эркинов",
    "Елена Ким", "Азамат Бекболотов", "Ольга Иванова", "Санжар Мамытов", "Асель Ормонова",
    "Дмитрий Орлов", "Жылдыз Токтогулова", "Марат Сагынов", "Наталья Попова",
    "Эмиль Курманов", "Бермет Алиева", "Сергей Козлов", "Айжан Исакова",
    "Улан Дуйшенов", "Татьяна Белова", "Кубат Мусаев",
]

SERVICE_WEIGHT = {"A": 30, "B": 20, "C": 20, "D": 10, "E": 20}
HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17]
HOUR_WEIGHTS = [8, 12, 12, 9, 5, 9, 11, 9, 5]
PEAK_HOURS = {10, 11, 15, 16}
WEEKDAY_FACTOR = [1.0, 1.0, 1.0, 1.0, 1.0, 0.5, 0.2]  # пн..вс


@contextmanager
def explicit_timestamps(*models):
    """created_at задаём сами (иначе auto_now_add подставит текущее время)."""
    fields = [model._meta.get_field("created_at") for model in models]
    for field in fields:
        field.auto_now_add = False
    try:
        yield
    finally:
        for field in fields:
            field.auto_now_add = True


class Command(BaseCommand):
    help = "Создаёт демо-данные (можно запускать повторно, дубликатов не будет)."

    def add_arguments(self, parser):
        parser.add_argument("--history", action="store_true", help="История талонов за прошлые дни.")
        parser.add_argument("--days", type=int, default=30, help="Дней истории (по умолчанию 30).")
        parser.add_argument("--live", action="store_true", help="Талоны на сегодня: очередь и обслуженные.")
        parser.add_argument("--refresh", action="store_true", help="Сначала удалить талоны демо-посетителей.")

    # ---------- пользователи и справочники ----------

    def _user(self, username, role, first_name, last_name, hashed):
        extra = {"is_staff": True, "is_superuser": True} if role == User.Role.ADMIN else {}
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                "email": f"{username}@example.com", "role": role, "password": hashed,
                "first_name": first_name, "last_name": last_name, **extra,
            },
        )
        if not created and not user.first_name:
            user.first_name, user.last_name = first_name, last_name
            user.save(update_fields=["first_name", "last_name"])
        return user

    def _build_world(self, hashed):
        staff_names = iter(STAFF_NAMES)
        world = []
        for spec in ORGANIZATIONS:
            parent = Organization.objects.filter(name=spec["parent"]).first() if spec["parent"] else None
            org, _ = Organization.objects.get_or_create(
                name=spec["name"], defaults={"address": spec["address"], "parent": parent}
            )
            services = {}
            for name, prefix, minutes in spec["services"]:
                services[prefix], _ = Service.objects.get_or_create(
                    organization=org, prefix=prefix,
                    defaults={"name": name, "avg_duration_minutes": minutes},
                )
            windows = []
            for (number, prefixes), username in zip(spec["windows"].items(), spec["staff"]):
                first, last = next(staff_names).split(" ", 1)
                staff = self._user(username, User.Role.STAFF, first, last, hashed)
                window, _ = ServiceWindow.objects.get_or_create(
                    organization=org, number=number, defaults={"staff": staff}
                )
                window.services.set([services[p] for p in prefixes])
                windows.append((window, prefixes))
            world.append({"org": org, "daily": spec["daily"], "services": services, "windows": windows})
        return world

    # ---------- планирование талонов ----------

    def _plan_ticket(self, rng, entry, prefix, created, visitor, status=None):
        service = entry["services"][prefix]
        window = rng.choice([w for w, prefixes in entry["windows"] if prefix in prefixes])
        if status is None:
            roll = rng.random()
            status = (
                Ticket.Status.COMPLETED if roll < 0.74
                else Ticket.Status.CANCELLED if roll < 0.87
                else Ticket.Status.SKIPPED
            )
        plan = {
            "service": service, "visitor": visitor, "status": status, "created": created,
            "window": None, "called": None, "started": None, "finished": None, "closed": None,
        }
        if status == Ticket.Status.WAITING:
            return plan
        if status == Ticket.Status.CANCELLED:
            plan["closed"] = created + timedelta(minutes=rng.randint(2, 30))
            return plan
        wait = rng.randint(2, 10) + (rng.randint(0, 14) if created.hour in PEAK_HOURS else 0)
        plan["window"] = window
        plan["called"] = created + timedelta(minutes=wait)
        if status == Ticket.Status.SKIPPED:
            plan["closed"] = plan["called"] + timedelta(minutes=5)
            return plan
        plan["started"] = plan["called"] + timedelta(minutes=rng.randint(1, 2))
        duration = max(2, round(service.avg_duration_minutes * rng.uniform(0.6, 1.5)))
        plan["finished"] = plan["started"] + timedelta(minutes=duration)
        return plan

    @staticmethod
    def _assign_numbers(plans, day, start_numbers):
        counters = {}
        for plan in sorted(plans, key=lambda p: p["created"]):
            sid = plan["service"].id
            if sid not in counters:
                counters[sid] = start_numbers.get((sid, day), 0)
            counters[sid] += 1
            plan["number"] = counters[sid]
            plan["date"] = day

    @staticmethod
    def _existing_numbers(first_day, last_day):
        rows = (
            Ticket.objects.filter(date__range=(first_day, last_day))
            .order_by()
            .values("service_id", "date")
            .annotate(last=Max("number"))
        )
        return {(row["service_id"], row["date"]): row["last"] for row in rows}

    # ---------- запись в базу (пачками, чтобы быстро работать с облачной БД) ----------

    @transaction.atomic
    def _store(self, plans):
        Type = QueueEvent.EventType
        tickets = [
            Ticket(
                service=p["service"], visitor=p["visitor"], window=p["window"], date=p["date"],
                number=p["number"], status=p["status"], created_at=p["created"],
                called_at=p["called"], started_at=p["started"], finished_at=p["finished"],
            )
            for p in plans
        ]
        events = []
        with explicit_timestamps(Ticket, QueueEvent):
            Ticket.objects.bulk_create(tickets, batch_size=500, ignore_conflicts=True)
            for plan, ticket in zip(plans, tickets):
                staff = plan["window"].staff if plan["window"] else None
                visitor = plan["visitor"]
                events.append(QueueEvent(ticket=ticket, event_type=Type.CREATED, actor=visitor, created_at=plan["created"]))
                if plan["status"] == Ticket.Status.CANCELLED:
                    events.append(QueueEvent(ticket=ticket, event_type=Type.CANCELLED, actor=visitor, created_at=plan["closed"]))
                    continue
                if plan["called"]:
                    events.append(QueueEvent(ticket=ticket, event_type=Type.CALLED, actor=staff, created_at=plan["called"]))
                if plan["status"] == Ticket.Status.SKIPPED:
                    events.append(QueueEvent(ticket=ticket, event_type=Type.SKIPPED, actor=staff, created_at=plan["closed"]))
                if plan["started"]:
                    events.append(QueueEvent(ticket=ticket, event_type=Type.STARTED, actor=staff, created_at=plan["started"]))
                if plan["finished"]:
                    events.append(QueueEvent(ticket=ticket, event_type=Type.COMPLETED, actor=staff, created_at=plan["finished"]))
            QueueEvent.objects.bulk_create(events, batch_size=500)
        return len(tickets)

    # ---------- история и сегодняшний день ----------

    def _seed_history(self, world, visitors, days):
        today = timezone.localdate()
        if Ticket.objects.filter(visitor__in=visitors, date__lt=today).exists():
            return 0
        rng = random.Random(2026)
        zone = timezone.get_current_timezone()
        start_numbers = self._existing_numbers(today - timedelta(days=days), today - timedelta(days=1))
        plans = []
        for offset in range(days, 0, -1):
            day = today - timedelta(days=offset)
            factor = WEEKDAY_FACTOR[day.weekday()]
            for entry in world:
                prefixes = list(entry["services"])
                weights = [SERVICE_WEIGHT[p] for p in prefixes]
                count = round(entry["daily"] * factor * rng.uniform(0.7, 1.3))
                day_plans = []
                for _ in range(count):
                    prefix = rng.choices(prefixes, weights)[0]
                    hour = rng.choices(HOURS, HOUR_WEIGHTS)[0]
                    created = datetime.combine(
                        day, time(hour, rng.randint(0, 59), rng.randint(0, 59)), tzinfo=zone
                    )
                    day_plans.append(self._plan_ticket(rng, entry, prefix, created, rng.choice(visitors)))
                self._assign_numbers(day_plans, day, start_numbers)
                plans.extend(day_plans)
        return self._store(plans)

    def _seed_live(self, world, visitors):
        today = timezone.localdate()
        if Ticket.objects.filter(visitor__in=visitors, date=today).exists():
            return 0
        rng = random.Random(today.toordinal())  # своя очередь на каждый день
        zone = timezone.get_current_timezone()
        now = timezone.now()
        day_start = datetime.combine(today, time(0, 1), tzinfo=zone)
        start_numbers = self._existing_numbers(today, today)
        pool = [v for v in visitors if v.username != "demo_visitor"]  # demo_visitor оставляем свободным
        rng.shuffle(pool)

        done_from = max(day_start, now - timedelta(hours=4))
        done_to = now - timedelta(minutes=70)
        wait_from = max(day_start, now - timedelta(minutes=45))
        wait_span = int((now - timedelta(minutes=1) - wait_from).total_seconds())

        plans = []
        for entry in world:
            prefixes = list(entry["services"])
            weights = [SERVICE_WEIGHT[p] for p in prefixes]
            entry_plans = []
            if done_to - done_from > timedelta(minutes=5):
                span = int((done_to - done_from).total_seconds())
                for _ in range(rng.randint(4, 7)):
                    prefix = rng.choices(prefixes, weights)[0]
                    created = (done_from + timedelta(seconds=rng.randint(0, span))).astimezone(zone)
                    entry_plans.append(self._plan_ticket(
                        rng, entry, prefix, created, rng.choice(visitors), Ticket.Status.COMPLETED))
            if wait_span > 0:
                for _ in range(rng.randint(3, 6)):
                    if not pool:
                        break
                    prefix = rng.choices(prefixes, weights)[0]
                    created = (wait_from + timedelta(seconds=rng.randint(0, wait_span))).astimezone(zone)
                    entry_plans.append(self._plan_ticket(
                        rng, entry, prefix, created, pool.pop(), Ticket.Status.WAITING))
            self._assign_numbers(entry_plans, today, start_numbers)
            plans.extend(entry_plans)
        return self._store(plans)

    # ---------- команда ----------

    def handle(self, *args, **options):
        if not (settings.DEBUG or os.getenv("DEMO_MODE") == "1"):
            raise CommandError("Демо-данные создаются только при DEBUG=True или DEMO_MODE=1.")
        if not 1 <= options["days"] <= 120:
            raise CommandError("--days: число от 1 до 120.")

        hashed = make_password(DEMO_PASSWORD)  # хэш считаем один раз для всех демо-аккаунтов
        self._user("demo_admin", User.Role.ADMIN, "Азамат", "Сулейманов", hashed)
        visitors = [self._user("demo_visitor", User.Role.VISITOR, "Иван", "Петров", hashed)]
        for index, full_name in enumerate(VISITOR_NAMES, start=1):
            first, last = full_name.split(" ", 1)
            visitors.append(self._user(f"visitor{index:02d}", User.Role.VISITOR, first, last, hashed))
        world = self._build_world(hashed)

        if options["refresh"]:
            removed, _ = Ticket.objects.filter(visitor__in=visitors).delete()
            self.stdout.write(f"Удалено записей демо-талонов и журнала: {removed}")

        history = self._seed_history(world, visitors, options["days"]) if options["history"] else 0
        live = self._seed_live(world, visitors) if options["live"] else 0

        self.stdout.write(self.style.SUCCESS(
            f"Готово. Главная организация id={world[0]['org'].id}. Логины: demo_visitor, visitor01..20, "
            f"demo_staff1..8, demo_admin. Пароль у всех: {DEMO_PASSWORD}"
        ))
        if options["history"] or options["live"]:
            self.stdout.write(f"Талонов создано: история {history}, сегодня {live}")
