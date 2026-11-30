from django.urls import include, path
from rest_framework.routers import SimpleRouter

from apps.accounts.admin_views import AdminUserViewSet
from apps.analytics.views import EventLogView, StatsView
from apps.catalog.admin_views import AdminOrganizationViewSet, AdminServiceViewSet, AdminWindowViewSet

router = SimpleRouter()
router.register("organizations", AdminOrganizationViewSet, basename="admin-organization")
router.register("services", AdminServiceViewSet, basename="admin-service")
router.register("windows", AdminWindowViewSet, basename="admin-window")
router.register("users", AdminUserViewSet, basename="admin-user")

urlpatterns = [
    path("stats/", StatsView.as_view()),
    path("events/", EventLogView.as_view()),
    path("", include(router.urls)),
]