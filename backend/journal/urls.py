from django.urls import path
from . import views
from .first_access import first_access
urlpatterns=[
    path("primeiro-acesso/", first_access),
    path("api/health/",views.health),
    path("api/login/",views.login),
    path("api/logout/",views.logout),
    path("api/encounters/",views.Encounters.as_view()),
    path("api/encounters/<uuid:pk>/",views.SingleEncounter.as_view()),
    path("api/encounters/<uuid:pk>/complete/",views.complete_encounter),
    path("api/places/",views.Places.as_view()),
    path("api/places/<uuid:pk>/",views.SinglePlace.as_view()),
    path("api/places/<uuid:pk>/photos/",views.list_photos),
    path("api/photos/<uuid:pk>/",views.photo_detail),
    path("api/portrait/",views.portrait),
]

