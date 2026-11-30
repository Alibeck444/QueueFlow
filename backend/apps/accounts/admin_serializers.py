from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import User


class AdminUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, style={"input_type": "password"})

    class Meta:
        model = User
        fields = (
            "id", "username", "email", "first_name", "last_name",
            "role", "is_active", "password", "date_joined",
        )
        read_only_fields = ("id", "date_joined")

    def validate_password(self, value):
        try:
            password_validation.validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        return value

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "Укажите пароль."})
        request = self.context.get("request")
        if self.instance is not None and request and self.instance.pk == request.user.pk:
            if attrs.get("role", self.instance.role) != self.instance.role:
                raise serializers.ValidationError({"role": "Нельзя менять собственную роль."})
            if attrs.get("is_active", True) is False:
                raise serializers.ValidationError({"is_active": "Нельзя деактивировать самого себя."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        user = super().update(instance, validated_data)
        if password:
            user.set_password(password)
            user.save(update_fields=["password"])
        return user