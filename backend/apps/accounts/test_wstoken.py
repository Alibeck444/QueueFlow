import time
from unittest import mock

from django.core import signing
from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.accounts.wstoken import WS_TOKEN_MAX_AGE, make_ws_token, read_ws_token


class WsTokenTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("vis", "vis@example.com", "pass12345")

    def test_endpoint_requires_login(self):
        self.assertEqual(self.client.post("/api/auth/ws-token/").status_code, 403)

    def test_endpoint_returns_token_of_current_user(self):
        self.client.force_authenticate(self.user)
        response = self.client.post("/api/auth/ws-token/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(read_ws_token(response.data["token"]), self.user.pk)

    def test_garbage_and_foreign_tokens_are_rejected(self):
        self.assertIsNone(read_ws_token("garbage"))
        foreign = signing.dumps({"uid": self.user.pk}, salt="another-purpose")
        self.assertIsNone(read_ws_token(foreign))

    def test_token_expires(self):
        token = make_ws_token(self.user)
        later = time.time() + WS_TOKEN_MAX_AGE + 5
        with mock.patch("django.core.signing.time.time", return_value=later):
            self.assertIsNone(read_ws_token(token))