from rest_framework import serializers
from .models import Place,Photo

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
