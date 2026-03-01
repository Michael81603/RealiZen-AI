import json

from django.conf import settings
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai_service.client import stream_chat_answer
from apps.ai_service.parser import normalize_output
from .models import Conversation, ConversationMessage, Idea
from .serializers import (
    ConversationDetailSerializer,
    ConversationMessageSerializer,
    ConversationSerializer,
    ConversationStreamSerializer,
    IdeaGenerateSerializer,
    IdeaSerializer,
)
from .services import build_generated_content


def _truncate_text(value: str, limit: int) -> str:
    text = (value or "").strip()
    if len(text) <= limit:
        return text
    if limit <= 3:
        return text[:limit]
    return f"{text[:limit - 3]}..."


def _sse(event: str, payload: dict):
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _conversation_title(question: str) -> str:
    return _truncate_text(question, 60) or "Nouvelle conversation"


def _build_recent_context(conversation: Conversation, max_messages: int = 4) -> str:
    messages = list(
        conversation.messages.order_by("-created_at").values("role", "content")[:max_messages]
    )
    lines = []
    for item in reversed(messages):
        role = "User" if item["role"] == "user" else "Assistant"
        content = _truncate_text(item.get("content", ""), 260)
        if content:
            lines.append(f"{role}: {content}")
    return "\n".join(lines)


def _build_structured_input(
    conversation: Conversation,
    question: str,
    provisional_answer: str,
) -> str:
    context = _build_recent_context(conversation=conversation, max_messages=6)
    blocks = [
        f"Question actuelle: {_truncate_text(question, 700)}",
        context and f"Contexte conversation:\n{context}",
        provisional_answer and f"Reponse provisoire: {_truncate_text(provisional_answer, 900)}",
        "Instruction: Reponds a la question actuelle en restant coherent avec le contexte.",
    ]
    text = "\n\n".join(block for block in blocks if block)
    return _truncate_text(text, 3000)


def _build_stream_generated_content(
    conversation: Conversation,
    question: str,
    domain: str,
    answer_text: str,
) -> dict:
    # Default fast path: avoid a second blocking LLM call after stream completion.
    if not getattr(settings, "AI_STREAM_STRUCTURED_WITH_LLM", False):
        generated_content = normalize_output(
            data={"answer": answer_text},
            input_text=question,
            domain=domain,
        )
        if answer_text:
            generated_content["answer"] = answer_text
        return generated_content

    structured_input = _build_structured_input(
        conversation=conversation,
        question=question,
        provisional_answer=answer_text,
    )
    generated_content = build_generated_content(
        input_text=structured_input,
        domain=domain,
    )
    if answer_text:
        generated_content["answer"] = answer_text
    return generated_content


def _build_conversation_text(conversation: Conversation) -> str:
    lines = [
        f"Conversation #{conversation.id}",
        f"Titre: {conversation.title or 'Sans titre'}",
        "",
    ]

    for message in conversation.messages.order_by("created_at"):
        prefix = "Vous" if message.role == "user" else "IA"
        lines.append(f"{prefix}: {message.content}")
        if message.idea and message.role == "assistant":
            generated = message.idea.generated_content or {}
            suggestions = generated.get("suggestions") or []
            if suggestions:
                lines.append("Suggestions:")
                for item in suggestions[:3]:
                    lines.append(f"- {item}")
        lines.append("")

    return "\n".join(lines).strip()


class IdeaGenerateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = IdeaGenerateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        generated_content = build_generated_content(
            input_text=data["input_text"],
            domain=data.get("domain") or None,
        )

        idea = Idea.objects.create(
            user=request.user,
            input_text=data["input_text"],
            domain=data.get("domain") or None,
            generated_content=generated_content,
        )
        return Response(IdeaSerializer(idea).data, status=status.HTTP_201_CREATED)


class IdeaListView(generics.ListAPIView):
    serializer_class = IdeaSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Idea.objects.filter(user=self.request.user).prefetch_related("messages")


class IdeaDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = IdeaSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Idea.objects.filter(user=self.request.user).prefetch_related("messages")


class ConversationListView(generics.ListAPIView):
    serializer_class = ConversationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Conversation.objects.filter(user=self.request.user)


class ConversationLatestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        conversation = (
            Conversation.objects.filter(user=request.user)
            .prefetch_related("messages__idea")
            .first()
        )
        if not conversation:
            return Response({"conversation": None}, status=status.HTTP_200_OK)
        return Response(
            {"conversation": ConversationDetailSerializer(conversation).data},
            status=status.HTTP_200_OK,
        )


class ConversationDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk: int):
        conversation = get_object_or_404(
            Conversation.objects.prefetch_related("messages__idea"),
            pk=pk,
            user=request.user,
        )
        return Response(ConversationDetailSerializer(conversation).data, status=status.HTTP_200_OK)


class ConversationExportTextView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, conversation_id: int):
        conversation = get_object_or_404(
            Conversation.objects.prefetch_related("messages__idea"),
            pk=conversation_id,
            user=request.user,
        )
        text = _build_conversation_text(conversation)
        return Response(
            {"conversation_id": conversation.id, "text": text},
            status=status.HTTP_200_OK,
        )


class ConversationStreamView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ConversationStreamSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        question = data["question"].strip()
        if not question:
            return Response({"detail": "Question vide."}, status=status.HTTP_400_BAD_REQUEST)

        requested_domain = data.get("domain") or None
        conversation_id = data.get("conversation_id")

        if conversation_id:
            conversation = get_object_or_404(Conversation, pk=conversation_id, user=request.user)
            if requested_domain and conversation.domain != requested_domain:
                conversation.domain = requested_domain
                conversation.save(update_fields=["domain", "updated_at"])
        else:
            conversation = Conversation.objects.create(
                user=request.user,
                title=_conversation_title(question),
                domain=requested_domain,
            )

        context = _build_recent_context(conversation=conversation, max_messages=6)
        ConversationMessage.objects.create(
            conversation=conversation,
            role="user",
            content=question,
        )
        if not conversation.title:
            conversation.title = _conversation_title(question)
        conversation.save(update_fields=["title", "updated_at"])

        effective_domain = requested_domain or conversation.domain or "other"

        def event_stream():
            chunks: list[str] = []
            try:
                for chunk in stream_chat_answer(
                    question=question,
                    domain=effective_domain,
                    context=context,
                ):
                    if not chunk:
                        continue
                    chunks.append(chunk)
                    yield _sse("chunk", {"text": chunk})

                answer_text = "".join(chunks).strip()
                generated_content = _build_stream_generated_content(
                    conversation=conversation,
                    question=question,
                    domain=effective_domain,
                    answer_text=answer_text,
                )

                idea = Idea.objects.create(
                    user=request.user,
                    input_text=question,
                    domain=effective_domain,
                    generated_content=generated_content,
                )
                assistant_message = ConversationMessage.objects.create(
                    conversation=conversation,
                    role="assistant",
                    content=generated_content.get("answer") or answer_text,
                    idea=idea,
                )
                conversation.save(update_fields=["updated_at"])

                yield _sse(
                    "done",
                    {
                        "conversation": ConversationSerializer(conversation).data,
                        "message": ConversationMessageSerializer(assistant_message).data,
                        "idea": IdeaSerializer(idea).data,
                    },
                )
            except Exception:
                yield _sse(
                    "error",
                    {"message": "Erreur pendant la generation en streaming."},
                )

        response = StreamingHttpResponse(
            event_stream(),
            content_type="text/event-stream",
            status=status.HTTP_200_OK,
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response
