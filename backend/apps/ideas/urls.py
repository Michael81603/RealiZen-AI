from django.urls import path

from .views import (
    ConversationDetailView,
    ConversationExportTextView,
    ConversationLatestView,
    ConversationListView,
    ConversationStreamView,
    IdeaDetailView,
    IdeaGenerateView,
    IdeaListView,
)

urlpatterns = [
    path('generate/', IdeaGenerateView.as_view(), name='ideas-generate'),
    path("conversations/", ConversationListView.as_view(), name="conversations-list"),
    path("conversations/latest/", ConversationLatestView.as_view(), name="conversations-latest"),
    path("conversations/stream/", ConversationStreamView.as_view(), name="conversations-stream"),
    path("conversations/<int:pk>/", ConversationDetailView.as_view(), name="conversations-detail"),
    path(
        "conversations/<int:conversation_id>/export-text/",
        ConversationExportTextView.as_view(),
        name="conversations-export-text",
    ),
    path('', IdeaListView.as_view(), name='ideas-list'),
    path('<int:pk>/', IdeaDetailView.as_view(), name='ideas-detail'),
]
