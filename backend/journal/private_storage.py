import re

from django.core.files.base import ContentFile
from django.core.files.storage import Storage
from django.db import connection, transaction
from django.db.models import Sum
from rest_framework.exceptions import ValidationError

from .models import PrivateImage


class PrivateDatabaseStorage(Storage):
    """No public URL. Images are served only by authenticated diary API views."""

    max_file_bytes = 5_000_000
    max_total_bytes = 160 * 1024 * 1024
    key_pattern = re.compile(r"(?:places/[0-9a-f-]{36}/|portrait/)[0-9a-f-]{36}\.jpg\Z")

    def _open(self, name, mode="rb"):
        if mode != "rb":
            raise ValueError("A mídia privada é somente leitura por este método.")
        try:
            data = PrivateImage.objects.values_list("data", flat=True).get(pk=name)
        except PrivateImage.DoesNotExist as exc:
            raise FileNotFoundError(name) from exc
        return ContentFile(bytes(data), name=name)

    def _save(self, name, content):
        if not self.key_pattern.fullmatch(name):
            raise ValueError("Identificador de mídia privada inválido.")
        data = content.read(self.max_file_bytes + 1)
        if not data.startswith(b"\xff\xd8") or len(data) > self.max_file_bytes:
            raise ValidationError({"file": "A foto normalizada precisa caber em 5 MB."})
        with transaction.atomic():
            if connection.vendor == "postgresql":
                # Serialize album quota checks for the whole transaction.
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_xact_lock(%s, %s)", [461261, 1])
            used = PrivateImage.objects.aggregate(total=Sum("size_bytes"))["total"] or 0
            if used + len(data) > self.max_total_bytes:
                raise ValidationError({"file": "O álbum atingiu seu limite de 160 MiB."})
            PrivateImage.objects.create(key=name, data=data, size_bytes=len(data))
        return name

    def exists(self, name):
        return PrivateImage.objects.filter(pk=name).exists()

    def delete(self, name):
        PrivateImage.objects.filter(pk=name).delete()

    def size(self, name):
        return PrivateImage.objects.values_list("size_bytes", flat=True).get(pk=name)
