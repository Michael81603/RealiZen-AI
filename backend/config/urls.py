from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.ai_service.client import ollama_health


@extend_schema(
    responses={200: OpenApiResponse(description="API healthy")},
)
@api_view(['GET'])
@permission_classes([AllowAny])
def health(request):
    return Response({'status': 'ok'})


@extend_schema(
    responses={
        200: OpenApiResponse(description="AI healthy"),
        503: OpenApiResponse(description="AI unavailable"),
    },
)
@api_view(["GET"])
@permission_classes([AllowAny])
def health_ai(request):
    status = ollama_health()
    http_status = 200 if status.get("ok") else 503
    return Response(status, status=http_status)


urlpatterns = [
    path('admin/', admin.site.urls),
    path('health/', health, name='health'),
    path("health/ai/", health_ai, name="health-ai"),
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/auth/', include('apps.accounts.urls')),
    path('api/ideas/', include('apps.ideas.urls')),
    path('api/exports/', include('apps.exports.urls')),
]
