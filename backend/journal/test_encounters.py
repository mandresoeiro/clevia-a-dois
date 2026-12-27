from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework.test import APITestCase
from .models import Member, Place


class EncountersTests(APITestCase):
    def setUp(self):
        cache.clear()
        for slot in (1, 2, 3):
            email = f"member{slot}@example.test"
            account = get_user_model().objects.create_user(username=email, email=email, password="test-fixture-only")
            if slot != 3:
                Member.objects.create(slot=slot, user=account)
        self.sample = {
            "title": "Encontro fictício", "location": "Café exemplo", "city": "Belém",
            "scheduled_on": "2026-12-30", "scheduled_at": "16:30",
            "checklist": [{"group": "Organização", "text": "Fazer reserva", "done": False}],
            "expenses": [{"label": "Item", "cents": None}],
            "service_percent": 10, "notes": "Planejamento fictício",
        }

    def login(self, slot):
        self.client.credentials()
        result = self.client.post("/api/login/", {"email": f"member{slot}@example.test", "password": "test-fixture-only"}, format="json")
        if result.status_code == 200:
            self.client.credentials(HTTP_AUTHORIZATION="Bearer " + result.data["token"])
        return result

    def test_shared_plan_and_idempotent_memory(self):
        self.assertEqual(self.client.get("/api/encounters/").status_code, 401)
        self.assertEqual(self.login(3).status_code, 401)
        self.assertEqual(self.login(1).status_code, 200)
        created = self.client.post("/api/encounters/", self.sample, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        route = f"/api/encounters/{created.data['id']}/"
        self.assertEqual(self.login(2).status_code, 200)
        self.assertEqual(self.client.get(route).data["title"], self.sample["title"])
        self.assertIn("no-store", self.client.get(route)["Cache-Control"])
        changed = self.client.patch(route, {"checklist": [{"group": "Organização", "text": "Fazer reserva", "done": True}]}, format="json")
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertEqual(self.login(1).status_code, 200)
        self.assertTrue(self.client.get(route).data["checklist"][0]["done"])
        self.assertEqual(self.client.post(route+"complete/", {}, format="json").status_code, 400)
        finished = self.client.post(route+"complete/", {"notes":"Foi ótimo.", "category":"cafe"}, format="json")
        self.assertEqual(finished.status_code, 200, finished.data)
        self.assertIsNotNone(finished.data["completed_at"])
        self.assertEqual(Place.objects.count(), 1)
        self.assertEqual(self.client.post(route+"complete/", {"notes":"Não duplicar."}, format="json").data["place_id"], finished.data["place_id"])
        self.assertEqual(Place.objects.count(), 1)
        self.client.credentials()
        self.assertEqual(self.client.get(route).status_code, 401)
        self.assertEqual(self.client.post(route+"complete/", {}, format="json").status_code, 401)
        self.login(2)
        self.assertEqual(self.client.delete(route).status_code, 204)
        self.assertEqual(Place.objects.count(), 1)

    def test_invalid_budget_and_checklist(self):
        self.login(1)
        for patch in (
            {"expenses":[{"label":"erro","cents":-10}]},
            {"service_percent":31},
            {"checklist":[{"group":"a","text":"","done":False}]},
            {"scheduled_at":"99:00"},
        ):
            with self.subTest(patch=patch):
                self.assertEqual(self.client.post("/api/encounters/", {**self.sample,**patch}, format="json").status_code, 400)
