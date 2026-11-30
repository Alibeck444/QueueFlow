from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from datetime import timedelta

from apps.accounts.permissions import IsStaffRole, IsVisitor
from apps.catalog.models import ServiceWindow, Organization

from apps.catalog.models import Service
from .models import Ticket
from .serializers import TicketCreateSerializer, TicketSerializer
from .services import (
    ACTIVE_STATUSES, QueueError, call_next, cancel_ticket, complete_service,
    create_ticket, skip_ticket, start_service, recall_ticket,
)


def run(func, *args, **kwargs):
    """Превращает ошибку правил очереди в ответ 400 с понятным текстом."""
    try:
        return func(*args, **kwargs)
    except QueueError as exc:
        raise ValidationError({"detail": str(exc)})


def ticket_queryset():
    return Ticket.objects.select_related("service", "window", "visitor")


# ---------- Посетитель ----------

class TicketListCreateView(APIView):
    permission_classes = [IsVisitor]

    def get(self, request):
        queryset = ticket_queryset().filter(visitor=request.user).order_by("-created_at")
        scope = request.query_params.get("scope")
        if scope == "active":
            queryset = queryset.filter(status__in=ACTIVE_STATUSES)
        elif scope == "history":
            queryset = queryset.exclude(status__in=ACTIVE_STATUSES)
        return Response(TicketSerializer(queryset, many=True).data)

    def post(self, request):
        serializer = TicketCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ticket = run(create_ticket, visitor=request.user, service=serializer.validated_data["service"])
        return Response(TicketSerializer(ticket).data, status=status.HTTP_201_CREATED)


class TicketDetailView(APIView):
    permission_classes = [IsVisitor]

    def get(self, request, pk):
        ticket = get_object_or_404(ticket_queryset(), pk=pk, visitor=request.user)
        return Response(TicketSerializer(ticket).data)


class TicketCancelView(APIView):
    permission_classes = [IsVisitor]

    def post(self, request, pk):
        # Чужой талон не найдётся: фильтр по visitor даёт 404, а не 403.
        ticket = get_object_or_404(ticket_queryset(), pk=pk, visitor=request.user)
        ticket = run(cancel_ticket, ticket, actor=request.user)
        return Response(TicketSerializer(ticket).data)


# ---------- Сотрудник ----------

def get_staff_window(user):
    window = (
        ServiceWindow.objects.filter(staff=user, is_active=True)
        .select_related("organization")
        .order_by("number")
        .first()
    )
    if window is None:
        raise ValidationError({"detail": "Вам не назначено окно обслуживания."})
    return window


class StaffWindowView(APIView):
    permission_classes = [IsStaffRole]

    def get(self, request):
        window = get_staff_window(request.user)
        today = timezone.localdate()
        current = ticket_queryset().filter(
            window=window, date=today,
            status__in=[Ticket.Status.CALLED, Ticket.Status.SERVING],
        ).first()
        waiting = ticket_queryset().filter(
            service__in=window.services.all(), date=today, status=Ticket.Status.WAITING
        ).order_by("created_at", "id")[:50]
        skipped = ticket_queryset().filter(
            window=window, date=today, status=Ticket.Status.SKIPPED
        ).order_by("-called_at", "-id")
        history = ticket_queryset().filter(
            window=window, date=today, status=Ticket.Status.COMPLETED
        ).order_by("-finished_at", "-id")[:20]
        return Response({
            "window": {
                "id": window.id,
                "number": window.number,
                "organization": window.organization.name,
            },
            "current": TicketSerializer(current).data if current else None,
            "waiting": TicketSerializer(waiting, many=True).data,
            "skipped": TicketSerializer(skipped, many=True).data,
            "history": TicketSerializer(history, many=True).data,
        })


class StaffCallNextView(APIView):
    permission_classes = [IsStaffRole]

    def post(self, request):
        window = get_staff_window(request.user)
        ticket = run(call_next, window=window, actor=request.user)
        if ticket is None:
            return Response({"ticket": None, "detail": "Очередь пуста."})
        return Response({"ticket": TicketSerializer(ticket).data})


class StaffTicketActionView(APIView):
    """Начать, завершить или пропустить талон. Только талоны своего окна."""

    permission_classes = [IsStaffRole]
    ACTIONS = {
        "start": start_service, "complete": complete_service,
        "skip": skip_ticket, "recall": recall_ticket,
    }
    action = None

    def post(self, request, pk):
        ticket = get_object_or_404(ticket_queryset(), pk=pk, window__staff=request.user)
        ticket = run(self.ACTIONS[self.action], ticket, actor=request.user)
        return Response(TicketSerializer(ticket).data)

# ---------- Электронное табло (публичное, без входа) ----------

class BoardView(APIView):
    """Данные для табло в зале. Только номера талонов, без имён посетителей."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request, org_id):
        organization = get_object_or_404(Organization, pk=org_id, is_active=True)
        base = Ticket.objects.filter(
            service__organization=organization, date=timezone.localdate()
        ).select_related("service", "window")
        now = base.filter(
            status__in=[Ticket.Status.CALLED, Ticket.Status.SERVING], window__isnull=False
        ).order_by("-called_at")[:5]
        waiting = base.filter(status=Ticket.Status.WAITING).order_by("created_at", "id")[:5]

        def row(ticket):
            return {
                "code": ticket.code,
                "service": ticket.service.name,
                "window_number": ticket.window.number if ticket.window else None,
            }

        return Response({
            "organization": organization.name,
            "now": [row(t) for t in now],
            "waiting": [row(t) for t in waiting],
            "updated_at": timezone.now(),
        })

# ---------- Публичные цифры для главной страницы ----------

class OverviewView(APIView):
    """Общие данные без входа: количество услуг и окон, среднее ожидание."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        active_services = Service.objects.filter(is_active=True, organization__is_active=True)
        since = timezone.now() - timedelta(days=30)
        waits = (
            Ticket.objects.filter(started_at__isnull=False, created_at__gte=since)
            .order_by("-created_at")
            .values_list("created_at", "started_at")[:1000]
        )
        seconds = [max(0, (started - created).total_seconds()) for created, started in waits]
        avg_wait = round(sum(seconds) / len(seconds) / 60) if seconds else None
        names = list(active_services.order_by("name").values_list("name", flat=True).distinct()[:8])
        return Response({
            "services_count": active_services.count(),
            "windows_count": ServiceWindow.objects.filter(
                is_active=True, organization__is_active=True
            ).count(),
            "avg_wait_minutes": avg_wait,
            "service_names": names,
        })