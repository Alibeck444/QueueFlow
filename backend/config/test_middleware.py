from rest_framework.test import APITestCase


class NoStoreTests(APITestCase):
    def test_api_responses_are_not_cacheable(self):
        response = self.client.get("/api/public/overview/")
        self.assertEqual(response["Cache-Control"], "no-store")