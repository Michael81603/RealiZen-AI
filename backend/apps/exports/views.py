from urllib.parse import quote_plus

from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from apps.ideas.models import Idea
from .image_service import build_image_bytes
from .pdf_service import build_pdf_bytes
from .serializers import ShareIdeaSerializer
from .text_service import build_idea_text


def _build_share_url(platform: str, text: str, app_url: str = ""):
    encoded_text = quote_plus(text)
    encoded_url = quote_plus(app_url) if app_url else quote_plus("https://example.com")

    if platform == "x":
        return f"https://twitter.com/intent/tweet?text={encoded_text}"
    if platform == "whatsapp":
        return f"https://wa.me/?text={encoded_text}"
    if platform == "telegram":
        return f"https://t.me/share/url?url={encoded_url}&text={encoded_text}"
    if platform == "facebook":
        return f"https://www.facebook.com/sharer/sharer.php?u={encoded_url}&quote={encoded_text}"
    if platform == "linkedin":
        return f"https://www.linkedin.com/sharing/share-offsite/?url={encoded_url}"
    if platform == "email":
        return f"mailto:?subject={quote_plus('RealiZen-AI Idea')}&body={encoded_text}"
    return None


class ExportPdfView(GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, idea_id: int):
        idea = get_object_or_404(Idea, pk=idea_id, user=request.user)
        buffer = build_pdf_bytes(idea)
        idea.exported = True
        idea.save(update_fields=['exported'])
        return FileResponse(buffer, as_attachment=True, filename=f'idea-{idea.id}.pdf')


class ExportImageView(GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, idea_id: int):
        idea = get_object_or_404(Idea, pk=idea_id, user=request.user)
        buffer = build_image_bytes(idea)
        idea.exported = True
        idea.save(update_fields=['exported'])
        return FileResponse(buffer, as_attachment=True, filename=f"idea-{idea.id}.png")


class ExportTextView(GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, idea_id: int):
        idea = get_object_or_404(Idea, pk=idea_id, user=request.user)
        text = build_idea_text(idea)
        idea.exported = True
        idea.save(update_fields=["exported"])
        return Response({"idea_id": idea.id, "text": text}, status=status.HTTP_200_OK)


class ShareIdeaView(GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, idea_id: int):
        idea = get_object_or_404(Idea, pk=idea_id, user=request.user)
        serializer = ShareIdeaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        platform = serializer.validated_data["platform"]
        app_url = serializer.validated_data.get("app_url", "")
        share_text = build_idea_text(idea)
        share_url = _build_share_url(platform=platform, text=share_text, app_url=app_url)

        idea.exported = True
        idea.save(update_fields=["exported"])

        return Response(
            {
                "idea_id": idea.id,
                "platform": platform,
                "share_text": share_text,
                "share_url": share_url,
            },
            status=status.HTTP_200_OK,
        )
