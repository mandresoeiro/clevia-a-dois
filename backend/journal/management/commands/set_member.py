from getpass import getpass
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand,CommandError
from django.core.validators import validate_email
from django.db import transaction
from journal.models import Member

class Command(BaseCommand):
    help="Cria uma das duas contas, ou redefine a senha da mesma conta."
    def add_arguments(self,parser):
        parser.add_argument("slot",type=int,choices=[1,2])
        parser.add_argument("email")
    @transaction.atomic
    def handle(self,*args,**opts):
        slot,email=opts["slot"],opts["email"].strip().lower()
        try: validate_email(email)
        except ValidationError as exc: raise CommandError("E-mail inválido.") from exc
        if len(email)>150: raise CommandError("E-mail muito longo.")
        member=Member.objects.select_related("user").filter(pk=slot).first()
        if member and member.user.username!=email:
            raise CommandError("Vaga já ocupada por outra conta; não houve alteração.")
        if not member and get_user_model().objects.filter(username__iexact=email).exists():
            raise CommandError("Esse e-mail já está cadastrado; não houve alteração.")
        password=getpass("Senha (não aparece): ")
        if password!=getpass("Confirme a senha: "): raise CommandError("As senhas diferem.")
        try: validate_password(password)
        except ValidationError as exc: raise CommandError(" ".join(exc.messages)) from exc
        if member:
            member.user.set_password(password)
            member.user.save(update_fields=["password"])
            member.tokens.all().delete()
        else:
            user=get_user_model().objects.create_user(username=email,email=email,password=password)
            Member.objects.create(slot=slot,user=user)
        self.stdout.write(self.style.SUCCESS(f"Conta da vaga {slot} configurada."))
