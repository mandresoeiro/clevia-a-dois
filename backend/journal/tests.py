import io
from tempfile import TemporaryDirectory
from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase
from .models import Member, PrivateImage, Session

class PrivateDiaryTests(APITestCase):
    def setUp(self):
        cache.clear()
        media=TemporaryDirectory()
        self.addCleanup(media.cleanup)
        media_override=override_settings(MEDIA_ROOT=media.name)
        media_override.enable()
        self.addCleanup(media_override.disable)
        user=get_user_model()
        self.password="local-fixture-secret"
        for index,email in enumerate(["one@example.test","two@example.test","outside@example.test"],1):
            account=user.objects.create_user(username=email,email=email,password=self.password)
            if index<3: Member.objects.create(slot=index,user=account)
    def login(self,address="one@example.test"):
        self.client.credentials()
        response=self.client.post("/api/login/",{"email":address,"password":self.password},format="json")
        if response.status_code==200:
            self.client.credentials(HTTP_AUTHORIZATION="Bearer "+response.data["token"])
        return response
    def image(self):
        data=io.BytesIO()
        Image.new("RGB",(10,10),"red").save(data,format="JPEG")
        return SimpleUploadedFile("example.jpg",data.getvalue(),content_type="image/jpeg")
    def test_two_members_only_and_revocation(self):
        self.assertEqual(self.client.get("/api/places/").status_code,401)
        self.assertEqual(self.login("outside@example.test").status_code,401)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Member.objects.create(slot=3,user=get_user_model().objects.get(username="outside@example.test"))
        self.assertEqual(self.login().status_code,200)
        self.assertEqual(self.client.get("/api/places/").status_code,200)
        self.assertEqual(self.client.post("/api/logout/").status_code,204)
        self.assertEqual(self.client.get("/api/places/").status_code,401)
        self.assertEqual(self.login().status_code,200)
        Session.objects.update(expires_at=timezone.now()-timedelta(seconds=1))
        self.assertEqual(self.client.get("/api/places/").status_code,401)
    def test_shared_places_cover_media_and_portrait(self):
        payload={"title":"Passeio","visited_on":"2026-12-09","category":"beach","city":"Belém"}
        self.login()
        created=self.client.post("/api/places/",payload,format="json")
        self.assertEqual(created.status_code,201)
        place_id=created.data["id"]
        base=f"/api/places/{place_id}/"
        uploaded=self.client.post(base+"photos/",{"file":self.image()},format="multipart")
        self.assertEqual(uploaded.status_code,201,uploaded.data)
        media=f"/api/photos/{uploaded.data['id']}/"
        self.assertEqual(self.client.patch(base,{"cover_id":uploaded.data["id"]},format="json").status_code,200)
        self.assertEqual(self.client.post("/api/portrait/",{"file":self.image()},format="multipart").status_code,204)
        self.assertEqual(self.login("two@example.test").status_code,200)
        self.assertEqual(self.client.get(base).json()["cover_id"],uploaded.data["id"])
        self.assertEqual(self.client.get(base+"photos/").data,[uploaded.data])
        for url in [media,"/api/portrait/"]:
            image=self.client.get(url)
            self.assertEqual(image.status_code,200)
            self.assertEqual(image["Content-Type"],"image/jpeg")
            self.assertIn("no-store",image["Cache-Control"])
            self.assertTrue(b"".join(image.streaming_content).startswith(b"\xff\xd8"))
        self.assertEqual(self.client.delete(media).status_code,204)
        self.assertIsNone(self.client.get(base).data["cover_id"])
        self.client.credentials()
        self.assertEqual(self.client.get(media).status_code,401)
        self.assertEqual(self.client.get("/api/portrait/").status_code,401)
    def test_input_validation_and_cors(self):
        self.assertEqual(self.client.get("/api/health/").status_code,200)
        allowed=self.client.options("/api/places/",HTTP_ORIGIN="http://localhost:3000",HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET")
        self.assertEqual(allowed.headers.get("access-control-allow-origin"),"http://localhost:3000")
        denied=self.client.options("/api/places/",HTTP_ORIGIN="https://untrusted.example",HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET")
        self.assertIsNone(denied.headers.get("access-control-allow-origin"))
        self.login()
        self.assertEqual(self.client.post("/api/portrait/",{"file":SimpleUploadedFile("wrong.jpg",b"wrong")},format="multipart").status_code,400)


@override_settings(STORAGES={
    "default": {"BACKEND": "journal.private_storage.PrivateDatabaseStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
})
class PrivateDatabaseMediaTests(PrivateDiaryTests):
    def test_database_payload_and_removal(self):
        self.assertEqual(self.login().status_code, 200)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.post("/api/portrait/", {"file": self.image()}, format="multipart").status_code, 204)
        row = PrivateImage.objects.get()
        self.assertEqual(row.size_bytes, len(row.data))
        self.assertTrue(bytes(row.data).startswith(b"\xff\xd8"))
        with self.assertRaises(NotImplementedError):
            default_storage.url(row.key)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.client.delete("/api/portrait/").status_code, 204)
        self.assertFalse(PrivateImage.objects.exists())
