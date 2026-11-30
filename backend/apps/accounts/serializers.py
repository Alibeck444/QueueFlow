from django.contrib.auth import authenticate, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import User


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "role")
        read_only_fields = fields


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    password_confirm = serializers.CharField(write_only=True, style={"input_type": "password"})

    class Meta:
        model = User
        # Поля role нет намеренно: через регистрацию стать сотрудником или админом нельзя.
        fields = ("username", "email", "first_name", "last_name", "password", "password_confirm")

    def validate(self, attrs):
        password = attrs["password"]
        if password != attrs.pop("password_confirm"):
            raise serializers.ValidationError({"password_confirm": "Пароли не совпадают."})
        candidate = User(**{k: v for k, v in attrs.items() if k != "password"})
        try:
            password_validation.validate_password(password, user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()  # логин или email
    password = serializers.CharField(style={"input_type": "password"})

    def validate(self, attrs):
        identifier = attrs["identifier"].strip()
        username = identifier
        if "@" in identifier:
            found = User.objects.filter(email__iexact=identifier).first()
            if found:
                username = found.username
        user = authenticate(
            request=self.context.get("request"), username=username, password=attrs["password"]
        )
        if user is None:
            # Одно и то же сообщение для неверного логина и пароля.
            raise serializers.ValidationError("Неверный логин или пароль.")
        attrs["user"] = user
        return attrs

class ProfileSerializer(serializers.ModelSerializer):
    """Что пользователь может менять о себе. Логин и роль менять нельзя."""

    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "role")
        read_only_fields = ("id", "username", "role")

    def validate_email(self, value):
        value = value.strip()
        taken = User.objects.filter(email__iexact=value).exclude(pk=self.instance.pk).exists()
        if taken:
            raise serializers.ValidationError("Этот email уже используется.")
        return value


class PasswordChangeSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, style={"input_type": "password"})
    new_password = serializers.CharField(write_only=True, style={"input_type": "password"})
    new_password_confirm = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Текущий пароль указан неверно.")
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError({"new_password_confirm": "Пароли не совпадают."})
        try:
            password_validation.validate_password(
                attrs["new_password"], user=self.context["request"].user
            )
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs