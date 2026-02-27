from rest_framework import serializers


class ShareIdeaSerializer(serializers.Serializer):
    PLATFORM_CHOICES = [
        ("copy", "Copy"),
        ("x", "X"),
        ("whatsapp", "WhatsApp"),
        ("telegram", "Telegram"),
        ("facebook", "Facebook"),
        ("linkedin", "LinkedIn"),
        ("email", "Email"),
    ]

    platform = serializers.ChoiceField(choices=PLATFORM_CHOICES, default="copy")
    app_url = serializers.CharField(required=False, allow_blank=True, max_length=500)
