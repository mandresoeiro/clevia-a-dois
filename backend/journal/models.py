import uuid
from django.conf import settings
from django.db import models

class Member(models.Model):
    slot = models.PositiveSmallIntegerField(primary_key=True, choices=[(1, "1"), (2, "2")])
    user = models.OneToOneField(settings.AUTH_USER_MODEL,on_delete=models.CASCADE,related_name="diary_member")
    class Meta:
        constraints = [models.CheckConstraint(condition=models.Q(slot__in=[1,2]),name="member_has_one_of_two_slots")]

class Session(models.Model):
    member = models.ForeignKey(Member,on_delete=models.CASCADE,related_name="tokens")
    token_digest=models.CharField(max_length=64,unique=True)
    expires_at=models.DateTimeField(db_index=True)

class Place(models.Model):
    CATEGORIES = [(k,k) for k in ("beach","restaurant","cafe","hotel","nature","culture","landmark","faith","event","other")]
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    title=models.CharField(max_length=120)
    city=models.CharField(max_length=100,blank=True)
    region=models.CharField(max_length=100,blank=True)
    country=models.CharField(max_length=100,blank=True)
    visited_on=models.DateField()
    notes=models.TextField(max_length=5000,blank=True)
    order_summary=models.CharField(max_length=220,blank=True,default="")
    return_intent=models.CharField(max_length=5,blank=True,default="",choices=[("yes","Sim"),("maybe","Talvez"),("no","Não")])
    category=models.CharField(max_length=12,choices=CATEGORIES,default="other")
    tags=models.CharField(max_length=220,blank=True)
    cover=models.ForeignKey("Photo",null=True,blank=True,on_delete=models.SET_NULL,related_name="+")
    class Meta:
        ordering=["-visited_on","id"]

class Photo(models.Model):
    id=models.UUIDField(primary_key=True,default=uuid.uuid4,editable=False)
    place=models.ForeignKey(Place,on_delete=models.CASCADE,related_name="photos")
    key=models.CharField(max_length=160,unique=True)
    created_at=models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering=["created_at","id"]

class Portrait(models.Model):
    id=models.PositiveSmallIntegerField(primary_key=True,default=1,editable=False)
    key=models.CharField(max_length=160,unique=True)


class PrivateImage(models.Model):
    """Immutable normalized image bytes, separate from list and export queries."""
    key = models.CharField(primary_key=True, max_length=160)
    data = models.BinaryField(editable=False)
    size_bytes = models.PositiveIntegerField(editable=False)



class Encounter(models.Model):
    """A private, shared plan that can become an existing diary memory."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=120)
    location = models.CharField(max_length=160, blank=True)
    city = models.CharField(max_length=100, blank=True)
    scheduled_on = models.DateField()
    scheduled_at = models.TimeField(null=True, blank=True)
    checklist = models.JSONField(default=list, blank=True)
    expenses = models.JSONField(default=list, blank=True)
    service_percent = models.PositiveSmallIntegerField(default=0)
    notes = models.TextField(max_length=5000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    place = models.OneToOneField(Place, on_delete=models.SET_NULL, null=True, blank=True, related_name="encounter")
    class Meta:
        ordering = ["-scheduled_on", "-scheduled_at", "-created_at"]
