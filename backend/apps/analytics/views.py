from datetime import timedelta

from django.db.models import Count, F, Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole
from apps.tickets.models import QueueEvent, Ticket

from .serializers import EventSerializer

ACTIVE = ["WAITING", "CALLED", "SERVING"]
MAX_RANGE_DAYS = 365


def read_date(request, name, default):
    raw = request.query_params.get(name)
    if not raw:
        return default
    try:
        parsed = parse_date(raw)
    except ValueError:
        parsed = None
    if parsed is None:
        raise ValidationError({"detail": f"Неверная дата в параметре {name}. Формат: ГГГГ-ММ-ДД."})
    return parsed


class StatsView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        date_to = read_date(request, "date_to", timezone.localdate())
        date_from = read_date(request, "date_from", date_to - timedelta(days=6))
        if date_from > date_to:
            raise ValidationError({"detail": "Дата начала позже даты конца."})
        if (date_to - date_from).days > MAX_RANGE_DAYS:
            raise ValidationError({"detail": f"Период не может быть длиннее {MAX_RANGE_DAYS} дней."})

        tickets = Ticket.objects.filter(date__range=(date_from, date_to))
        organization = request.query_params.get("organization")
        if organization:
            if not organization.isdigit():
                raise ValidationError({"detail": "Неверный параметр organization."})
            tickets = tickets.filter(service__organization_id=organization)

        totals = tickets.aggregate(
            total=Count("id"),
            completed=Count("id", filter=Q(status="COMPLETED")),
            cancelled=Count("id", filter=Q(status="CANCELLED")),
            skipped=Count("id", filter=Q(status="SKIPPED")),
            in_progress=Count("id", filter=Q(status__in=ACTIVE)),
        )

        durations = tickets.filter(
            status="COMPLETED", started_at__isnull=False, finished_at__isnull=False
        ).values_list("started_at", "finished_at")
        seconds = [(finished - started).total_seconds() for started, finished in durations]
        totals["avg_service_minutes"] = round(sum(seconds) / len(seconds) / 60, 1) if seconds else None

        per_day = {
            row["date"]: row
            for row in tickets.values("date")
            .annotate(
                issued=Count("id"),
                completed=Count("id", filter=Q(status="COMPLETED")),
                cancelled=Count("id", filter=Q(status="CANCELLED")),
            )
            .order_by("date")
        }
        by_day = []
        day = date_from
        while day <= date_to:
            row = per_day.get(day)
            by_day.append({
                "date": day.isoformat(),
                "issued": row["issued"] if row else 0,
                "completed": row["completed"] if row else 0,
                "cancelled": row["cancelled"] if row else 0,
            })
            day += timedelta(days=1)

        by_service = list(
            tickets.values(name=F("service__name")).annotate(count=Count("id")).order_by("-count", "name")
        )

        return Response({
            "range": {"from": date_from.isoformat(), "to": date_to.isoformat()},
            "totals": totals,
            "by_day": by_day,
            "by_service": by_service,
        })


class EventPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 200


class EventLogView(generics.ListAPIView):
    permission_classes = [IsAdminRole]
    serializer_class = EventSerializer
    pagination_class = EventPagination

    def get_queryset(self):
        queryset = QueueEvent.objects.select_related("ticket__service", "actor").order_by("-created_at", "-id")
        event_type = self.request.query_params.get("event_type")
        if event_type in QueueEvent.EventType.values:
            queryset = queryset.filter(event_type=event_type)
        return queryset