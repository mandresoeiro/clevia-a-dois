"""Expiring, single-use activation for the owner's shared diary account."""
import hashlib
import hmac
import os
import re
import secrets
import time

from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError
from django.db import IntegrityError, connection, transaction
from django.http import HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.utils.html import format_html
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods

from .models import Member

EMAIL_RE = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+\Z")
TOKEN_RE = re.compile(r"[A-Za-z0-9_-]{42,64}\Z")

PAGE = """<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Primeiro acesso · Clévia a Dois</title>
<style nonce="{nonce}">
body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5eee4;color:#133b2e;font:16px system-ui}}
main{{box-sizing:border-box;width:min(92%,420px);padding:32px;border-radius:20px;background:#fffdf7}}
h1{{font:700 36px Georgia;margin:0 0 12px}}p, label{{line-height:1.5}}
label{{display:block;margin-top:16px}}input,button{{box-sizing:border-box;width:100%;border-radius:8px;padding:12px;margin-top:6px;font:inherit}}
input{{background:white;border:1px solid #68776a}}button{{border:0;background:#133b2e;color:white;margin-top:20px}}button:disabled{{opacity:.6}}
</style>
<main><h1>Primeiro acesso</h1><p>Crie a senha da conta compartilhada da Clévia a Dois. Use pelo menos 12 caracteres.</p>
<form id="setup"><input type="hidden" name="csrfmiddlewaretoken" value="{csrf}">
<label>Nova senha<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>
<label>Confirme a nova senha<input name="confirmation" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>
<button type="submit" disabled>Criar senha</button></form><p id="status" role="status"></p>
<a href="https://mandresoeiro.github.io/clevia-a-dois/">Abrir a Clévia a Dois</a></main>
<script nonce="{nonce}">
(() => {{
const token = new URLSearchParams(window.location.hash.slice(1)).get('convite');
const form = document.querySelector('#setup'), status = document.querySelector('#status'), submit = form.querySelector('button');
if (token) {{ history.replaceState(null, '', location.pathname); submit.disabled = false; }} else {{ status.textContent = 'Abra o link de primeiro acesso para criar a senha.'; }}
form.addEventListener('submit', async event => {{
  event.preventDefault(); if (!token || submit.disabled) return;
  const body = new FormData(form); if (body.get('password') !== body.get('confirmation')) {{ status.textContent = 'As senhas não coincidem.'; return; }}
  body.set('token', token); body.delete('confirmation'); submit.disabled = true; status.textContent = 'Salvando…';
  try {{
    const result = await fetch(location.pathname, {{method:'POST', body, credentials:'same-origin', cache:'no-store'}});
    const data = await result.json();
    if (!result.ok) {{ status.textContent = data.detail; submit.disabled = false; return; }}
    form.reset(); form.hidden = true; status.textContent = 'Senha criada. Agora abra a Clévia e entre com o e-mail combinado.';
  }} catch {{ status.textContent = 'Não foi possível salvar a senha. Tente novamente ou abra o diário para verificar.'; submit.disabled = false; }}
}});
}})();
</script></html>"""


def safe(response, nonce=None):
    response["Cache-Control"] = "no-store, private"
    response["Referrer-Policy"] = "no-referrer"
    response["X-Frame-Options"] = "DENY"
    if nonce:
        response["Content-Security-Policy"] = (
            "default-src 'none'; connect-src 'self'; form-action 'self'; "
            f"script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; "
            "base-uri 'none'; frame-ancestors 'none'"
        )
    return response


@require_http_methods(["GET", "POST"])
@csrf_protect
def first_access(request):
    if request.method == "GET":
        nonce = secrets.token_urlsafe(16)
        return safe(HttpResponse(format_html(PAGE, nonce=nonce, csrf=get_token(request))), nonce)

    denied = {"detail": "O link não é válido, expirou ou já foi usado."}
    token = request.POST.get("token", "")
    expected = os.getenv("CLEVIA_SETUP_TOKEN_SHA256", "")
    try:
        expires = int(os.getenv("CLEVIA_SETUP_EXPIRES", "0"))
    except ValueError:
        expires = 0
    email = os.getenv("CLEVIA_SETUP_EMAIL", "").strip().lower()
    if not (
        TOKEN_RE.fullmatch(token)
        and EMAIL_RE.fullmatch(email)
        and len(email) <= 150
        and time.time() < expires
        and len(expected) == 64
        and hmac.compare_digest(hashlib.sha256(token.encode()).hexdigest(), expected)
    ):
        return safe(JsonResponse(denied, status=403))

    password = request.POST.get("password", "")
    user_model = get_user_model()
    user = user_model(username=email, email=email)
    if not 12 <= len(password) <= 128:
        return safe(JsonResponse({"detail": "Use entre 12 e 128 caracteres."}, status=400))
    try:
        password_validation.validate_password(password, user)
    except ValidationError as exc:
        return safe(JsonResponse({"detail": " ".join(exc.messages)}, status=400))

    try:
        with transaction.atomic():
            if connection.vendor == "postgresql":
                with connection.cursor() as cursor:
                    cursor.execute("SELECT pg_advisory_xact_lock(%s, %s)", [461261, 2])
            if Member.objects.exists() or user_model.objects.filter(username=email).exists():
                return safe(JsonResponse(denied, status=403))
            user.set_password(password)
            user.save(force_insert=True)
            Member.objects.create(user=user, slot=1)
    except IntegrityError:
        return safe(JsonResponse(denied, status=403))
    return safe(JsonResponse({"ok": True}, status=201))
