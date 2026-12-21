import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.utils import timezone
from django.contrib.auth.hashers import check_password, make_password
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from .models import Usuario


def register_account(data):
    email = str(data.get('email', '')).strip().lower()
    nombre = str(data.get('nombre', '')).strip()
    apellido = str(data.get('apellido', '')).strip()
    password = data.get('password')
    try:
        validate_email(email)
    except ValidationError as error:
        raise ValueError('Ingresa un correo electrónico válido.') from error
    if not nombre or len(nombre) > 60 or len(apellido) > 60:
        raise ValueError('El nombre o apellido no es válido.')
    if not isinstance(password, str) or len(password) < 10:
        raise ValueError('La contraseña debe tener al menos 10 caracteres.')
    if Usuario.objects.filter(email=email).exists():
        raise ValueError('Este correo ya está registrado.')
    if not settings.EMAIL_HOST_USER or not settings.EMAIL_HOST_PASSWORD:
        raise ValueError('El envío de correo no está configurado en el servidor.')

    code = f'{secrets.randbelow(900000) + 100000:06d}'
    user = Usuario.objects.create(
        nombre=nombre, apellido=apellido, email=email,
        password=make_password(password), email_verificado=False,
        codigo_verificacion_hash=hashlib.sha256(code.encode()).hexdigest(),
        codigo_verificacion_expira=timezone.now() + timedelta(minutes=10),
        intentos_verificacion=0,
    )
    try:
        send_mail(
            'Confirma tu correo en Brigada Hostel',
            f'Tu código de verificación es {code}. Vence en 10 minutos.',
            settings.DEFAULT_FROM_EMAIL, [email], fail_silently=False,
        )
    except Exception:
        user.delete()
        raise
    return {'message': 'Código enviado. Ingrésalo para confirmar tu cuenta.', 'requiresEmailVerification': True}


def verify_account(email_input, code_input):
    email = str(email_input or '').strip().lower()
    code = str(code_input or '').strip()
    try:
        validate_email(email)
    except ValidationError as error:
        raise ValueError('Correo o código inválido.') from error
    if len(code) != 6 or not code.isdigit():
        raise ValueError('Correo o código inválido.')
    user = Usuario.objects.filter(email=email).first()
    if (not user or user.email_verificado or not user.codigo_verificacion_hash
            or not user.codigo_verificacion_expira or user.codigo_verificacion_expira <= timezone.now()
            or user.intentos_verificacion >= 5):
        raise ValueError('El código venció o no es válido. Regístrate nuevamente para recibir otro.')
    if hashlib.sha256(code.encode()).hexdigest() != user.codigo_verificacion_hash:
        user.intentos_verificacion += 1
        user.save(update_fields=['intentos_verificacion'])
        raise ValueError('Código incorrecto.')
    user.email_verificado = True
    user.codigo_verificacion_hash = ''
    user.codigo_verificacion_expira = None
    user.save(update_fields=['email_verificado', 'codigo_verificacion_hash', 'codigo_verificacion_expira'])
    return {'message': 'Correo confirmado. Ya puedes iniciar sesión.'}


def google_account(credential):
    if not settings.GOOGLE_CLIENT_ID or not isinstance(credential, str):
        raise ValueError('El acceso con Google no está configurado.')
    try:
        payload = id_token.verify_oauth2_token(credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID)
    except Exception as error:
        raise ValueError('La credencial de Google no es válida.') from error
    email = str(payload.get('email', '')).strip().lower()
    if not email or payload.get('email_verified') is not True:
        raise ValueError('Google no confirmó la dirección de correo.')
    user = Usuario.objects.filter(email=email).first()
    if not user:
        full_name = str(payload.get('name') or email.split('@')[0]).strip()
        name_parts = full_name.split(maxsplit=1)
        user = Usuario.objects.create(
            nombre=name_parts[0][:60], apellido=(name_parts[1] if len(name_parts) > 1 else '')[:60],
            email=email, password=make_password(secrets.token_urlsafe(32)), email_verificado=True,
        )
    elif not user.email_verificado:
        user.email_verificado = True
        user.save(update_fields=['email_verificado'])
    return {'id': str(user.id), 'nombre': user.nombre, 'apellido': user.apellido, 'email': user.email, 'rol': user.rol}
