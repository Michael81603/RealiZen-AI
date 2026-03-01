import json
import re
from collections.abc import Iterator

import httpx
from django.conf import settings

from .parser import normalize_output
from .prompts import build_chat_prompt, build_prompt

EXPECTED_JSON_KEYS = {
    "domain",
    "answer",
    "suggestions",
    "creative_variants",
    "inspirations",
    "simple_plan",
    "recommendations",
    "direct_answer",
    "response",
    "final_answer",
}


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


def _parse_partial_value(raw_value: str):
    value = (raw_value or "").strip().rstrip(",").strip()
    if not value:
        return None

    try:
        return json.loads(value)
    except Exception:
        pass

    # Recover partial quoted strings.
    if value.startswith('"'):
        body = value[1:]
        quote_end = body.rfind('"')
        if quote_end != -1:
            body = body[:quote_end]
        body = body.replace('\\"', '"').replace("\\n", "\n")
        text = body.strip()
        return text or None

    # Recover partial list-like fragments.
    if value.startswith("["):
        body = value[1:]
        if "]" in body:
            body = body.split("]", 1)[0]
        parts = [p.strip() for p in re.split(r",\s*", body) if p.strip()]
        items = []
        for part in parts:
            item = part.strip().strip('"').strip("'")
            item = item.replace('\\"', '"').replace("\\n", " ")
            item = " ".join(item.split())
            if item:
                items.append(item)
        return items or None

    cleaned = " ".join(value.strip('"').split())
    return cleaned or None


def _extract_partial_payload(text: str):
    matches = [
        match
        for match in re.finditer(r'"([a-zA-Z_]+)"\s*:', text)
        if match.group(1) in EXPECTED_JSON_KEYS
    ]
    if not matches:
        return {}

    partial = {}
    for index, match in enumerate(matches):
        key = match.group(1)
        value_start = match.end()
        value_end = matches[index + 1].start() if index + 1 < len(matches) else len(text)
        raw_value = text[value_start:value_end]
        parsed_value = _parse_partial_value(raw_value)
        if parsed_value is not None:
            partial[key] = parsed_value
    return partial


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

    # 4) partial recovery for truncated model output
    partial = _extract_partial_payload(text)
    if partial:
        return partial

    return {}


def _has_meaningful_content(payload: dict):
    if not isinstance(payload, dict):
        return False

    text_fields = ("answer", "direct_answer", "response", "final_answer")
    if any(isinstance(payload.get(key), str) and payload.get(key).strip() for key in text_fields):
        return True

    list_fields = ("suggestions", "creative_variants", "inspirations", "simple_plan", "recommendations")
    for key in list_fields:
        value = payload.get(key)
        if isinstance(value, str) and value.strip():
            return True
        if isinstance(value, list) and any(str(item).strip() for item in value):
            return True
    return False


def _build_payload(prompt: str, input_text: str):
    word_count = len(re.findall(r"\w+", input_text or ""))
    temperature = 0.82 if word_count < 14 else 0.74

    return {
        "model": settings.AI_MODEL,
        "prompt": prompt,
        "format": "json",
        "stream": False,
        "options": {
            "temperature": temperature,
            "top_p": 0.92,
            "repeat_penalty": 1.08,
            "num_predict": 220,
        },
    }


def _call_ollama(payload: dict, timeout: int):
    with httpx.Client(timeout=timeout) as client:
        res = client.post(f"{settings.AI_BASE_URL}/api/generate", json=payload)
        res.raise_for_status()
        return res.json().get("response", "{}")


def _build_stream_payload(prompt: str, input_text: str):
    word_count = len(re.findall(r"\w+", input_text or ""))
    temperature = 0.76 if word_count < 14 else 0.7

    return {
        "model": settings.AI_MODEL,
        "prompt": prompt,
        "stream": True,
        "options": {
            "temperature": temperature,
            "top_p": 0.92,
            "repeat_penalty": 1.08,
            "num_predict": 260,
        },
    }


def stream_chat_answer(question: str, domain: str | None, context: str = "") -> Iterator[str]:
    prompt = build_chat_prompt(question=question, domain=domain, context=context)
    payload = _build_stream_payload(prompt=prompt, input_text=question)
    request_timeout = max(30, int(getattr(settings, "AI_TIMEOUT", 90)))

    try:
        with httpx.stream(
            "POST",
            f"{settings.AI_BASE_URL}/api/generate",
            json=payload,
            timeout=request_timeout,
        ) as response:
            response.raise_for_status()
            for line in response.iter_lines():
                if not line:
                    continue
                try:
                    item = json.loads(line)
                except Exception:
                    continue

                chunk = item.get("response") or ""
                if chunk:
                    yield chunk

                if item.get("done"):
                    break
    except Exception:
        fallback = normalize_output({}, input_text=question, domain=domain).get("answer", "")
        if fallback:
            yield fallback


def generate_idea_payload(input_text: str, domain: str | None):
    prompt = build_prompt(input_text=input_text, domain=domain)
    payload = _build_payload(prompt=prompt, input_text=input_text)

    # Some local models (especially quantized 3B/7B on CPU) can take >45s.
    # Keep timeout configurable from .env instead of forcing a low hard cap.
    request_timeout = max(30, int(getattr(settings, "AI_TIMEOUT", 90)))

    try:
        raw = _call_ollama(payload=payload, timeout=request_timeout)
        parsed = _extract_json_payload(raw)

        # Retry once with stricter formatting guidance when model output is empty/non-usable.
        if not _has_meaningful_content(parsed):
            retry_payload = _build_payload(
                prompt=(
                    f"{prompt}\n\n"
                    "IMPORTANT: return strict JSON only. "
                    "No markdown, no comments, no code fences."
                ),
                input_text=input_text,
            )
            retry_payload["options"]["temperature"] = max(0.68, retry_payload["options"]["temperature"] - 0.08)
            raw_retry = _call_ollama(payload=retry_payload, timeout=request_timeout)
            retry_parsed = _extract_json_payload(raw_retry)
            if _has_meaningful_content(retry_parsed):
                parsed = retry_parsed
    except Exception:
        return normalize_output({}, input_text=input_text, domain=domain)

    return normalize_output(parsed, input_text=input_text, domain=domain)
