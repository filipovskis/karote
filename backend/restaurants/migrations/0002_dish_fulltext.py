"""FULLTEXT index for dish search (MySQL/MariaDB only; other databases skip it)."""
from django.db import migrations


def add_index(apps, schema_editor):
    if schema_editor.connection.vendor == "mysql":
        schema_editor.execute("CREATE FULLTEXT INDEX dish_fulltext ON restaurants_dish (name, description)")


def drop_index(apps, schema_editor):
    if schema_editor.connection.vendor == "mysql":
        schema_editor.execute("DROP INDEX dish_fulltext ON restaurants_dish")


class Migration(migrations.Migration):
    atomic = False
    dependencies = [("restaurants", "0001_initial")]
    operations = [migrations.RunPython(add_index, drop_index)]
