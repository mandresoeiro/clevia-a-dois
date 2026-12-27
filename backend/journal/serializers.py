from rest_framework import serializers
from .models import Place, Photo, Encounter

class PlaceSerializer(serializers.ModelSerializer):
    cover_id=serializers.PrimaryKeyRelatedField(source="cover",queryset=Photo.objects.all(),allow_null=True,required=False)
    class Meta:
        model=Place
        fields=("id","title","city","region","country","visited_on","notes","order_summary","return_intent","category","tags","cover_id")
    def validate_cover_id(self,value):
        if value and (not self.instance or value.place_id!=self.instance.pk):
            raise serializers.ValidationError("Escolha uma imagem deste passeio.")
        return value

class PhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model=Photo
        fields=("id",)

class LoginSerializer(serializers.Serializer):
    email=serializers.EmailField(max_length=150)
    password=serializers.CharField(max_length=256,trim_whitespace=False,write_only=True)



class ChecklistItemSerializer(serializers.Serializer):
    group = serializers.CharField(max_length=60)
    text = serializers.CharField(max_length=220)
    done = serializers.BooleanField(default=False)


class ExpenseSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=120)
    # Integer centavos; null means the price is not yet confirmed.
    cents = serializers.IntegerField(min_value=0, max_value=100_000_000, allow_null=True)


class EncounterSerializer(serializers.ModelSerializer):
    checklist = ChecklistItemSerializer(many=True, max_length=100, required=False)
    expenses = ExpenseSerializer(many=True, max_length=40, required=False)
    service_percent = serializers.IntegerField(min_value=0, max_value=30, required=False)
    place_id = serializers.UUIDField(read_only=True, allow_null=True)
    class Meta:
        model = Encounter
        fields = ("id", "title", "location", "city", "scheduled_on", "scheduled_at",
                  "checklist", "expenses", "service_percent", "notes", "completed_at",
                  "place_id", "updated_at")
        read_only_fields = ("id", "completed_at", "place_id", "updated_at")


class EncounterCompletionSerializer(serializers.Serializer):
    order_summary = serializers.CharField(max_length=220, allow_blank=True, default="")
    notes = serializers.CharField(max_length=5000)
    return_intent = serializers.ChoiceField(choices=["yes", "maybe", "no", ""], default="", allow_blank=True)
    category = serializers.ChoiceField(choices=Place.CATEGORIES, default="other")
