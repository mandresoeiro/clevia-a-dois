"""Teste na API local com dois usuários fictícios. Cria e remove um passeio temporário."""
import base64
import json
import os
import urllib.request
import urllib.error
import uuid

BASE = os.environ.get("CLEVIA_TEST_URL", "http://127.0.0.1:8000").rstrip("/")
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=")

def req(path, *, method="GET", token=None, payload=None, file=None, status=(200,)):
    headers = {}
    data = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode()
    if file is not None:
        boundary = "clevia-" + uuid.uuid4().hex
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        data = (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"sample.png\"\r\n"
            "Content-Type: image/png\r\n\r\n"
        ).encode() + file + f"\r\n--{boundary}--\r\n".encode()
    request = urllib.request.Request(BASE + path, method=method, data=data, headers=headers)
    try:
        r = urllib.request.urlopen(request, timeout=12)
    except urllib.error.HTTPError as exc:
        r = exc
    with r:
        body = r.read()
        assert r.code in status, (path, method, r.code, body[:350])
        if body and "application/json" in r.headers.get("Content-Type", ""):
            return json.loads(body)
        return body

def login(var):
    return req("/api/login/", method="POST", payload={
        "email": os.environ[f"CLEVIA_TEST_{var}_EMAIL"],
        "password": os.environ[f"CLEVIA_TEST_{var}_PASSWORD"],
    })["token"]

req("/api/health/")
req("/api/places/", status=(401, 403))
req("/api/portrait/", status=(401, 403))
one, two = login("ONE"), login("TWO")
record = req("/api/places/", method="POST", token=one, status=(201,), payload={
    "title": "Passeio fictício de integração", "city": "Belém", "region": "Pará",
    "country": "Brasil", "visited_on": "2026-12-06", "notes": "Descartar após o teste.",
    "category": "cafe", "tags": "teste", "order_summary": "Cappuccino e bolo de limão", "return_intent": "yes",
})
record_id = record["id"]
try:
    shared = next(p for p in req("/api/places/", token=two) if p["id"] == record_id)
    assert shared["order_summary"] == "Cappuccino e bolo de limão" and shared["return_intent"] == "yes"
    req(f"/api/places/{record_id}/", method="PATCH", token=two, payload={"return_intent":"impossível"}, status=(400,))
    req(f"/api/places/{record_id}/", method="PATCH", token=two, payload={"notes":"Editado pela segunda conta."})
    media = req(f"/api/places/{record_id}/photos/", method="POST", token=one, file=PNG, status=(201,))
    photo_id = media["id"]
    req(f"/api/photos/{photo_id}/", status=(401,403))
    assert req(f"/api/photos/{photo_id}/", token=two)
    req(f"/api/places/{record_id}/", method="PATCH", token=two, payload={"cover_id":photo_id})
    assert req(f"/api/places/{record_id}/", token=one)["cover_id"] == photo_id
    req(f"/api/photos/{photo_id}/", method="DELETE", token=two, status=(204,200))
finally:
    req(f"/api/places/{record_id}/", method="DELETE", token=one, status=(204,200))
print("OK: duas contas compartilham dados; foto e diário bloqueados sem login; criação, edição e exclusão verificadas.")
