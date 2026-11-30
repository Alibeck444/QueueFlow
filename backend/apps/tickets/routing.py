from django.urls import path

from .consumers import BoardConsumer, UpdatesConsumer

websocket_urlpatterns = [
    path("ws/board/<int:org_id>/", BoardConsumer.as_asgi()),
    path("ws/updates/", UpdatesConsumer.as_asgi()),
]