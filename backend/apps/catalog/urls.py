from django.urls import path

from .views import OrganizationListView, ServiceListView

urlpatterns = [
    path("organizations/", OrganizationListView.as_view()),
    path("services/", ServiceListView.as_view()),
]