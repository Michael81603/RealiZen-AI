from django.urls import path

from .views import IdeaDetailView, IdeaGenerateView, IdeaListView

urlpatterns = [
    path('generate/', IdeaGenerateView.as_view(), name='ideas-generate'),
    path('', IdeaListView.as_view(), name='ideas-list'),
    path('<int:pk>/', IdeaDetailView.as_view(), name='ideas-detail'),
]
