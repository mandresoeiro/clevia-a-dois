import io
import secrets
import uuid
from datetime import timedelta
from django.conf import settings
from django.contrib.auth import authenticate
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import IntegrityError, transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import generics, status
from rest_framework.decorators import api_view, authentication_classes, parser_classes, permission_classes, throttle_classes
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from .authentication import digest
from .models import Member, Photo, Place, Portrait, Session, Encounter
from .serializers import LoginSerializer, PhotoSerializer, PlaceSerializer, EncounterSerializer, EncounterCompletionSerializer

Image.MAX_IMAGE_PIXELS=24_000_000
class LoginThrottle(AnonRateThrottle):
    rate="10/min"

@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    return Response({"ok":True})

@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login(request):
    s=LoginSerializer(data=request.data)
    s.is_valid(raise_exception=True)
    email=s.validated_data["email"].lower()
    user=authenticate(request,username=email,password=s.validated_data["password"])
    member=Member.objects.filter(user=user).first() if user is not None else None
    if not member:
        return Response({"detail":"Não foi possível entrar."},status=401,headers={"Cache-Control":"no-store"})
    token=secrets.token_urlsafe(32)
    now=timezone.now()
    Session.objects.filter(expires_at__lte=now).delete()
    Session.objects.create(member=member,token_digest=digest(token),expires_at=now+timedelta(hours=settings.SESSION_TOKEN_HOURS))
    return Response({"token":token},headers={"Cache-Control":"no-store"})

@api_view(["POST"])
def logout(request):
    request.auth.delete()
    return Response(status=204)

class Places(generics.ListCreateAPIView):
    queryset=Place.objects.all()
    serializer_class=PlaceSerializer

class SinglePlace(generics.RetrieveUpdateDestroyAPIView):
    queryset=Place.objects.all()
    serializer_class=PlaceSerializer
    def perform_destroy(self,instance):
        with transaction.atomic():
            keys=list(instance.photos.values_list("key",flat=True))
            instance.delete()
            for key in keys:
                transaction.on_commit(lambda key=key: default_storage.delete(key),robust=True)

def image_jpeg(request):
    file=request.FILES.get("file")
    if file is None or file.size>5_000_000:
        raise ValidationError({"file":"Envie uma foto de até 5 MB."})
    try:
        with Image.open(file,formats=["JPEG","PNG","WEBP"]) as img:
            if img.width*img.height>24_000_000:
                raise ValidationError({"file":"A imagem tem resolução muito grande."})
            final=ImageOps.exif_transpose(img).convert("RGB")
            final.thumbnail((1800,1800))
            result=io.BytesIO()
            final.save(result,format="JPEG",quality=84,optimize=True)
            return result.getvalue()
    except (UnidentifiedImageError,OSError,ValueError,Image.DecompressionBombError) as exc:
        raise ValidationError({"file":"Imagem inválida. Use JPEG, PNG ou WebP."}) from exc

def send_image(key):
    try: stream=default_storage.open(key,"rb")
    except FileNotFoundError as exc: raise NotFound("Foto não encontrada.") from exc
    response=FileResponse(stream, content_type="image/jpeg")
    response["Cache-Control"]="private, no-store"
    response["Content-Disposition"]='inline; filename="lembranca.jpg"'
    return response

@api_view(["GET","POST"])
@parser_classes([MultiPartParser,FormParser])
def list_photos(request,pk):
    place=get_object_or_404(Place,pk=pk)
    if request.method=="GET":
        return Response(PhotoSerializer(place.photos.all(),many=True).data)
    jpeg=image_jpeg(request)
    with transaction.atomic():
        place=get_object_or_404(Place.objects.select_for_update(),pk=pk)
        if place.photos.count()>=100:
            raise ValidationError({"file":"Limite de 100 fotos por passeio."})
        photo=Photo(place=place)
        photo.key=default_storage.save(f"places/{place.pk}/{photo.pk}.jpg",ContentFile(jpeg))
        try:
            photo.save(force_insert=True)
        except IntegrityError:
            if not transaction.get_connection().needs_rollback:
                default_storage.delete(photo.key)
            raise
    return Response(PhotoSerializer(photo).data,status=status.HTTP_201_CREATED)

@api_view(["GET","DELETE"])
def photo_detail(request,pk):
    photo=get_object_or_404(Photo,pk=pk)
    if request.method=="GET": return send_image(photo.key)
    with transaction.atomic():
        photo.delete()
        transaction.on_commit(lambda: default_storage.delete(photo.key),robust=True)
    return Response(status=204)

@api_view(["GET","POST","DELETE"])
@parser_classes([MultiPartParser,FormParser])
def portrait(request):
    if request.method=="GET":
        return send_image(get_object_or_404(Portrait,pk=1).key)
    if request.method=="DELETE":
        with transaction.atomic():
            row=get_object_or_404(Portrait.objects.select_for_update(),pk=1)
            row.delete()
            transaction.on_commit(lambda: default_storage.delete(row.key),robust=True)
        return Response(status=204)
    jpeg=image_jpeg(request)
    with transaction.atomic():
        row=Portrait.objects.select_for_update().filter(pk=1).first()
        key=default_storage.save(f"portrait/{uuid.uuid4()}.jpg",ContentFile(jpeg))
        try:
            if row:
                old=row.key
                row.key=key
                row.save(update_fields=["key"])
                transaction.on_commit(lambda: default_storage.delete(old),robust=True)
            else:
                Portrait.objects.create(pk=1,key=key)
        except IntegrityError:
            if not transaction.get_connection().needs_rollback:
                default_storage.delete(key)
            raise
    return Response(status=204)



# These endpoints inherit the same two-member authentication as the diary.


class Encounters(generics.ListCreateAPIView):
    queryset = Encounter.objects.all()
    serializer_class = EncounterSerializer


class SingleEncounter(generics.RetrieveUpdateDestroyAPIView):
    queryset = Encounter.objects.all()
    serializer_class = EncounterSerializer


@api_view(["POST"])
def complete_encounter(request, pk):
    """Record the real outing once, even if both members finish it together."""
    with transaction.atomic():
        encounter = get_object_or_404(Encounter.objects.select_for_update(), pk=pk)
        if encounter.completed_at:
            return Response(EncounterSerializer(encounter).data)
        serializer = EncounterCompletionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        place = Place.objects.create(
            title=(encounter.location or encounter.title)[:120],
            city=encounter.city,
            visited_on=encounter.scheduled_on,
            category=data["category"],
            order_summary=data["order_summary"],
            notes=data["notes"],
            return_intent=data["return_intent"],
        )
        encounter.place = place
        encounter.completed_at = timezone.now()
        encounter.save(update_fields=["place", "completed_at", "updated_at"])
        return Response(EncounterSerializer(encounter).data)
