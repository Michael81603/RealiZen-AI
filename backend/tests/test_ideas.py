from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.ideas.models import Idea


class ConversationStreamViewTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="alice",
            email="alice@example.com",
            password="Passw0rd123!",
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    @staticmethod
    def _stream_text(response) -> str:
        chunks = []
        for item in response.streaming_content:
            if isinstance(item, bytes):
                chunks.append(item.decode("utf-8"))
            else:
                chunks.append(str(item))
        return "".join(chunks)

    @override_settings(AI_STREAM_STRUCTURED_WITH_LLM=False)
    @patch("apps.ideas.views.build_generated_content")
    @patch("apps.ideas.views.stream_chat_answer")
    def test_stream_skips_second_llm_call_by_default(self, mock_stream_chat_answer, mock_build_generated_content):
        mock_stream_chat_answer.return_value = iter(["Reponse ", "rapide"])

        response = self.client.post(
            "/api/ideas/conversations/stream/",
            {"question": "Comment progresser vite en Python ?", "domain": "education"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        payload_text = self._stream_text(response)
        self.assertIn("event: done", payload_text)

        mock_stream_chat_answer.assert_called_once()
        mock_build_generated_content.assert_not_called()

        idea = Idea.objects.get()
        self.assertEqual(idea.domain, "education")
        self.assertEqual(idea.generated_content.get("answer"), "Reponse rapide")
        self.assertIn("suggestions", idea.generated_content)

    @override_settings(AI_STREAM_STRUCTURED_WITH_LLM=True)
    @patch("apps.ideas.views.build_generated_content")
    @patch("apps.ideas.views.stream_chat_answer")
    def test_stream_can_opt_in_second_llm_call(self, mock_stream_chat_answer, mock_build_generated_content):
        mock_stream_chat_answer.return_value = iter(["Reponse finale"])
        mock_build_generated_content.return_value = {
            "domain": "education",
            "answer": "placeholder",
            "suggestions": ["x"],
            "creative_variants": ["x"],
            "inspirations": ["x"],
            "simple_plan": ["x"],
            "recommendations": ["x"],
        }

        response = self.client.post(
            "/api/ideas/conversations/stream/",
            {"question": "Comment progresser vite en Python ?", "domain": "education"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        payload_text = self._stream_text(response)
        self.assertIn("event: done", payload_text)

        mock_build_generated_content.assert_called_once()

        idea = Idea.objects.get()
        self.assertEqual(idea.generated_content.get("answer"), "Reponse finale")
