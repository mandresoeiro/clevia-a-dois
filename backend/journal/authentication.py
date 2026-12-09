import hashlib
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from .models import Session

def digest(token):
    return hashlib.sha256(token.encode("ascii")).hexdigest()

class BearerAuthentication(BaseAuthentication):
    def authenticate(self,request):
        parts=get_authorization_header(request).split()
        if not parts: return None
        if len(parts)!=2 or parts[0].lower()!=b"bearer" or len(parts[1])!=43:
            raise AuthenticationFailed("Sessão inválida.")
        try:
            session=Session.objects.select_related("member__user").get(token_digest=digest(parts[1].decode("ascii")),expires_at__gt=timezone.now(),member__user__is_active=True)
        except (Session.DoesNotExist,UnicodeError):
            raise AuthenticationFailed("Sessão inválida ou expirada.")
        return session.member.user, session
    def authenticate_header(self,request):
        return "Bearer"
