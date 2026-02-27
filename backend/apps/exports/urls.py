from django.urls import path

from .views import ExportImageView, ExportPdfView, ExportTextView, ShareIdeaView

urlpatterns = [
    path('ideas/<int:idea_id>/pdf/', ExportPdfView.as_view(), name='export-idea-pdf'),
    path('ideas/<int:idea_id>/image/', ExportImageView.as_view(), name='export-idea-image'),
    path("ideas/<int:idea_id>/text/", ExportTextView.as_view(), name="export-idea-text"),
    path("ideas/<int:idea_id>/share/", ShareIdeaView.as_view(), name="share-idea"),
]
