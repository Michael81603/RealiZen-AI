import json
import re

import httpx
from django.conf import settings

from .parser import normalize_output
from .prompts import build_prompt


def ollama_health():
    try:
        with httpx.Client(timeout=5) as client:
            res = client.get(f"{settings.AI_BASE_URL}/api/tags")
            res.raise_for_status()
            payload = res.json()
    except Exception as exc:
        return {"ok": False, "error": str(exc), "models": []}

    models = [m.get("name") for m in payload.get("models", []) if m.get("name")]
    return {"ok": True, "models": models}


def _extract_json_payload(raw):
    if isinstance(raw, dict):
        return raw

    if not isinstance(raw, str):
        raw = str(raw or "")

    text = raw.strip()
    if not text:
        return {}

    # 1) direct parse
    try:
        return json.loads(text)
    except Exception:
        pass

    # 2) fenced json block parse
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, flags=re.IGNORECASE | re.DOTALL)
    if fence_match:
        candidate = fence_match.group(1)
        try:
            return json.loads(candidate)
        except Exception:
            pass

    # 3) extract first object-like slice
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        candidate = text[start : end + 1]
        try:
            return json.loads(candidate)
        except Exception:
            pass

    return {}


def generate_idea_payload(input_text: str, domain: str | None):
    prompt = build_prompt(input_text=input_text, domain=domain)

    payload = {
        "model": settings.AI_MODEL,
        "prompt": prompt,
        "format": "json",
        "stream": False,
    }

    try:
        with httpx.Client(timeout=settings.AI_TIMEOUT) as client:
            res = client.post(f"{settings.AI_BASE_URL}/api/generate", json=payload)
            res.raise_for_status()
            raw = res.json().get("response", "{}")
    except Exception:
        return normalize_output({}, input_text=input_text, domain=domain)

    parsed = _extract_json_payload(raw)
    return normalize_output(parsed, input_text=input_text, domain=domain)

