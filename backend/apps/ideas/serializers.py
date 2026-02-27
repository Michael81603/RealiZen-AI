from rest_framework import serializers

from .models import Idea


class IdeaGenerateSerializer(serializers.Serializer):
    input_text = serializers.CharField(max_length=3000)
    domain = serializers.ChoiceField(choices=Idea.DOMAIN_CHOICES, required=False, allow_null=True, allow_blank=True)


class IdeaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Idea
        fields = (
            'id',
            'input_text',
            'domain',
            'generated_content',
            'exported',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'generated_content', 'exported', 'created_at', 'updated_at')
