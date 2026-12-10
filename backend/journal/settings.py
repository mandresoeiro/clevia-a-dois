import os
from pathlib import Path
import dj_database_url
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.getenv("DJANGO_DEBUG", "0") == "1"
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("Defina DJANGO_SECRET_KEY.")
    SECRET_KEY = "dev-only-never-use-in-production"
ALLOWED_HOSTS = [v.strip() for v in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if v.strip()]
if os.getenv("RENDER") == "true" and os.getenv("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(os.environ["RENDER_EXTERNAL_HOSTNAME"])
INSTALLED_APPS = ["django.contrib.auth", "django.contrib.contenttypes", "corsheaders", "rest_framework", "journal"]
MIDDLEWARE = ["django.middleware.security.SecurityMiddleware", "corsheaders.middleware.CorsMiddleware", "journal.middleware.PrivateAPIResponses", "django.middleware.common.CommonMiddleware"]
ROOT_URLCONF = "journal.urls"
WSGI_APPLICATION = "journal.wsgi.application"
DATABASE_URL = os.getenv("DATABASE_URL", "")
if DATABASE_URL:
    DATABASES = {"default": dj_database_url.parse(DATABASE_URL, conn_max_age=0, ssl_require=not DEBUG)}
    if not DEBUG and DATABASES["default"]["ENGINE"] != "django.db.backends.postgresql":
        raise ImproperlyConfigured("A produção exige PostgreSQL.")
elif DEBUG:
    DATABASES = {"default": {"ENGINE":"django.db.backends.sqlite3", "NAME":BASE_DIR / "db.sqlite3"}}
else:
    raise ImproperlyConfigured("Defina DATABASE_URL com PostgreSQL.")
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
TIME_ZONE = "UTC"
USE_TZ = True
CORS_ALLOWED_ORIGINS = [v.strip() for v in os.getenv("CLEVIA_FRONTEND_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",") if v.strip()]
CORS_URLS_REGEX = r"^/api/"
CORS_ALLOW_CREDENTIALS = False
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["journal.authentication.BearerAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
}
AUTH_PASSWORD_VALIDATORS = [{"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS":{"min_length":12}}, {"NAME":"django.contrib.auth.password_validation.CommonPasswordValidator"}]
DATA_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 6 * 1024 * 1024
SESSION_TOKEN_HOURS = 8
MEDIA_ROOT = BASE_DIR / ".private-media"
if os.getenv("CLEVIA_MEDIA_MODE") == "database":
    STORAGES = {
        "default": {"BACKEND": "journal.private_storage.PrivateDatabaseStorage"},
        "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
    }
elif os.getenv("PRIVATE_S3_BUCKET"):
    if not DEBUG and not os.getenv("PRIVATE_S3_ENDPOINT", "").startswith("https://"):
        raise ImproperlyConfigured("PRIVATE_S3_ENDPOINT exige HTTPS em produção.")
    STORAGES = {"default": {"BACKEND":"storages.backends.s3.S3Storage", "OPTIONS":{
        "bucket_name":os.environ["PRIVATE_S3_BUCKET"],
        "endpoint_url":os.environ["PRIVATE_S3_ENDPOINT"],
        "region_name":os.getenv("PRIVATE_S3_REGION","us-east-1"),
        "access_key":os.environ["PRIVATE_S3_ACCESS_KEY"],
        "secret_key":os.environ["PRIVATE_S3_SECRET_KEY"],
        "default_acl":None, "querystring_auth":True, "file_overwrite":False,
        "addressing_style":"path",
    }}, "staticfiles":{"BACKEND":"django.contrib.staticfiles.storage.StaticFilesStorage"}}
elif not DEBUG:
    raise ImproperlyConfigured("Configure CLEVIA_MEDIA_MODE=database ou armazenamento privado persistente PRIVATE_S3_*.")
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "no-referrer"
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    CSRF_COOKIE_SECURE = True
    CSRF_COOKIE_HTTPONLY = True
    CSRF_COOKIE_SAMESITE = "Strict"
    SECURE_SSL_REDIRECT = True
    SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]
    SECURE_HSTS_SECONDS = 86400
