from apps.ai_service.client import generate_idea_payload


def build_generated_content(input_text: str, domain: str | None):
    return generate_idea_payload(input_text=input_text, domain=domain)
