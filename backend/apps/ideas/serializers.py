from rest_framework import serializers

from .models import Conversation, ConversationMessage, Idea


class IdeaGenerateSerializer(serializers.Serializer):
    input_text = serializers.CharField(max_length=3000)
    domain = serializers.ChoiceField(choices=Idea.DOMAIN_CHOICES, required=False, allow_null=True, allow_blank=True)


class IdeaSerializer(serializers.ModelSerializer):
    conversation_id = serializers.SerializerMethodField()

    class Meta:
        model = Idea
        fields = (
            'id',
            'input_text',
            'domain',
            'generated_content',
            'conversation_id',
            'exported',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'generated_content', 'exported', 'created_at', 'updated_at')

    def get_conversation_id(self, obj):
        message = obj.messages.order_by("-created_at").only("conversation_id").first()
        return message.conversation_id if message else None


class ConversationStreamSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=3000)
    domain = serializers.ChoiceField(choices=Idea.DOMAIN_CHOICES, required=False, allow_null=True, allow_blank=True)
    conversation_id = serializers.IntegerField(required=False)


class ConversationMessageSerializer(serializers.ModelSerializer):
    idea = IdeaSerializer(read_only=True)

    class Meta:
        model = ConversationMessage
        fields = (
            "id",
            "role",
            "content",
            "idea",
            "created_at",
        )
        read_only_fields = fields


class ConversationSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = (
            "id",
            "title",
            "domain",
            "message_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_message_count(self, obj):
        return obj.messages.count()


class ConversationDetailSerializer(ConversationSerializer):
    messages = ConversationMessageSerializer(many=True, read_only=True)

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ("messages",)
