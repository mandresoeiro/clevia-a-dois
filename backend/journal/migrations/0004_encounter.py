import uuid
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("journal", "0003_private_image")]
    operations = [
        migrations.CreateModel(
            name="Encounter",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=120)),
                ("location", models.CharField(blank=True, max_length=160)),
                ("city", models.CharField(blank=True, max_length=100)),
                ("scheduled_on", models.DateField()),
                ("scheduled_at", models.TimeField(blank=True, null=True)),
                ("checklist", models.JSONField(blank=True, default=list)),
                ("expenses", models.JSONField(blank=True, default=list)),
                ("service_percent", models.PositiveSmallIntegerField(default=0)),
                ("notes", models.TextField(blank=True, max_length=5000)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("completed_at", models.DateTimeField(blank=True, null=True)),
                ("place", models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="encounter", to="journal.place")),
            ],
            options={"ordering": ["-scheduled_on", "-scheduled_at", "-created_at"]},
        )
    ]
