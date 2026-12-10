from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("journal", "0002_place_order_summary_place_return_intent")]

    operations = [
        migrations.CreateModel(
            name="PrivateImage",
            fields=[
                ("key", models.CharField(max_length=160, primary_key=True, serialize=False)),
                ("data", models.BinaryField()),
                ("size_bytes", models.PositiveIntegerField(editable=False)),
            ],
        )
    ]
