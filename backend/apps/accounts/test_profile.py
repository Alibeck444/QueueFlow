from rest_framework.test import APITestCase

from apps.accounts.models import User

NEW_PASSWORD = "Str0ng-Pass-2026!"


class ProfileApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create_user("vis", "vis@example.com", "pass12345")
        cls.other = User.objects.create_user("other", "other@example.com", "pass12345")

    def setUp(self):
        self.client.force_authenticate(self.user)

    def test_profile_update_changes_name_and_email(self):
        response = self.client.patch(
            "/api/auth/me/",
            {"first_name": "Амин", "last_name": "Иванов", "email": "new@example.com"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual((self.user.first_name, self.user.email), ("Амин", "new@example.com"))

    def test_profile_cannot_change_role_or_username(self):
        response = self.client.patch(
            "/api/auth/me/", {"role": "ADMIN", "username": "hacker"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual((self.user.role, self.user.username), (User.Role.VISITOR, "vis"))

    def test_profile_rejects_email_of_another_user(self):
        response = self.client.patch("/api/auth/me/", {"email": "OTHER@example.com"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_profile_requires_login(self):
        self.client.force_authenticate(None)
        response = self.client.patch("/api/auth/me/", {"first_name": "x"}, format="json")
        self.assertEqual(response.status_code, 403)


class PasswordChangeTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("vis", "vis@example.com", "pass12345")
        self.client.login(username="vis", password="pass12345")

    def change(self, **overrides):
        body = {
            "old_password": "pass12345",
            "new_password": NEW_PASSWORD,
            "new_password_confirm": NEW_PASSWORD,
        }
        body.update(overrides)
        return self.client.post("/api/auth/password/", body, format="json")

    def test_password_is_changed_and_session_stays_valid(self):
        self.assertEqual(self.change().status_code, 204)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)  # всё ещё вошли

    def test_wrong_old_password_is_rejected(self):
        response = self.change(old_password="not-my-password")
        self.assertEqual(response.status_code, 400)
        self.assertIn("old_password", response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("pass12345"))

    def test_weak_new_password_is_rejected(self):
        response = self.change(new_password="12345678", new_password_confirm="12345678")
        self.assertEqual(response.status_code, 400)
        self.assertIn("new_password", response.data)

    def test_mismatched_confirmation_is_rejected(self):
        response = self.change(new_password_confirm="Other-Pass-2026!")
        self.assertEqual(response.status_code, 400)
        self.assertIn("new_password_confirm", response.data)