from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('dashboard', '0003_incidencia')]

    operations = [
        migrations.AddField(
            model_name='usuario', name='email_verificado',
            field=models.BooleanField(default=True), preserve_default=False,
        ),
        migrations.AddField(
            model_name='usuario', name='codigo_verificacion_hash',
            field=models.CharField(blank=True, default='', max_length=64),
        ),
        migrations.AddField(
            model_name='usuario', name='codigo_verificacion_expira',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='usuario', name='intentos_verificacion',
            field=models.PositiveSmallIntegerField(default=0),
        ),
    ]
