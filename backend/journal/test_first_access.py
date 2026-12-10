import hashlib
import os
import time
from unittest.mock import patch

from django.test import Client, TestCase

from .models import Member


class FirstAccessTests(TestCase):
    def test_expiring_single_use_and_csrf(self):
        token = "x" * 43
        config = {
            "CLEVIA_SETUP_TOKEN_SHA256": hashlib.sha256(token.encode()).hexdigest(),
            "CLEVIA_SETUP_EXPIRES": str(int(time.time()) + 60),
            "CLEVIA_SETUP_EMAIL": "owner@example.test",
        }
        client = Client(enforce_csrf_checks=True)
        with patch.dict(os.environ, config):
            page = client.get("/primeiro-acesso/")
            self.assertEqual(page.status_code, 200)
            self.assertIn("no-store", page["Cache-Control"])
            self.assertNotIn(token.encode(), page.content)
            csrf = client.cookies["csrftoken"].value
            body = {"token": token, "password": "a long test passphrase 31415"}
            self.assertEqual(client.post("/primeiro-acesso/", body).status_code, 403)
            body["csrfmiddlewaretoken"] = csrf
            self.assertEqual(client.post("/primeiro-acesso/", {**body, "token": "wrong"}).status_code, 403)
            with patch.dict(os.environ, {"CLEVIA_SETUP_EXPIRES": "1"}):
                self.assertEqual(client.post("/primeiro-acesso/", body).status_code, 403)
            self.assertEqual(client.post("/primeiro-acesso/", {**body, "password": "short"}).status_code, 400)
            self.assertEqual(client.post("/primeiro-acesso/", body).status_code, 201)
            self.assertEqual(client.post("/primeiro-acesso/", body).status_code, 403)
            self.assertEqual(Member.objects.get().user.email, "owner@example.test")
            self.assertTrue(Member.objects.get().user.check_password(body["password"]))
