from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Idea
from .serializers import IdeaGenerateSerializer, IdeaSerializer
from .services import build_generated_content


class IdeaGenerateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = IdeaGenerateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        generated_content = build_generated_content(
            input_text=data['input_text'],
            domain=data.get('domain') or None,
        )

        idea = Idea.objects.create(
            user=request.user,
            input_text=data['input_text'],
            domain=data.get('domain') or None,
            generated_content=generated_content,
        )
        return Response(IdeaSerializer(idea).data, status=status.HTTP_201_CREATED)


class IdeaListView(generics.ListAPIView):
    serializer_class = IdeaSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Idea.objects.filter(user=self.request.user)


class IdeaDetailView(generics.RetrieveDestroyAPIView):
    serializer_class = IdeaSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Idea.objects.filter(user=self.request.user)
