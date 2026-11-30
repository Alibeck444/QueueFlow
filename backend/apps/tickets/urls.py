from django.urls import path

from .views import (
    StaffCallNextView, StaffTicketActionView, StaffWindowView,
    TicketCancelView, TicketDetailView, TicketListCreateView,
    BoardView, OverviewView
)

urlpatterns = [
    path("tickets/", TicketListCreateView.as_view()),
    path("tickets/<int:pk>/", TicketDetailView.as_view()),
    path("tickets/<int:pk>/cancel/", TicketCancelView.as_view()),
    path("staff/window/", StaffWindowView.as_view()),
    path("staff/call-next/", StaffCallNextView.as_view()),
    path("staff/tickets/<int:pk>/start/", StaffTicketActionView.as_view(action="start")),
    path("staff/tickets/<int:pk>/complete/", StaffTicketActionView.as_view(action="complete")),
    path("staff/tickets/<int:pk>/skip/", StaffTicketActionView.as_view(action="skip")),
    path("board/<int:org_id>/", BoardView.as_view()),
    path("public/overview/", OverviewView.as_view()),
    path("staff/tickets/<int:pk>/recall/", StaffTicketActionView.as_view(action="recall")),
]