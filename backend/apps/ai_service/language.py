import re


FRENCH_MARKERS = {
    "bonjour",
    "merci",
    "salut",
    "quoi",
    "quel",
    "quelle",
    "quels",
    "quelles",
    "comment",
    "pourquoi",
    "que",
    "qui",
    "ce",
    "le",
    "la",
    "les",
    "de",
    "des",
    "du",
    "un",
    "une",
    "et",
    "pour",
    "avec",
    "dans",
    "sur",
    "est",
    "etre",
    "faire",
    "creer",
    "idee",
    "projet",
    "je",
    "j",
    "tu",
    "il",
    "elle",
    "on",
    "nous",
    "vous",
}

ENGLISH_MARKERS = {
    "hello",
    "thanks",
    "what",
    "which",
    "how",
    "why",
    "who",
    "where",
    "when",
    "the",
    "a",
    "an",
    "and",
    "or",
    "for",
    "with",
    "in",
    "on",
    "is",
    "are",
    "be",
    "make",
    "create",
    "idea",
    "project",
    "i",
    "my",
    "me",
    "your",
    "can",
    "could",
    "would",
    "please",
    "we",
    "you",
}

FRENCH_PATTERNS = (
    r"\bc(?:'| )est\b",
    r"\bqu(?:'| )est\b",
    r"\bqu(?:'| )est-ce\b",
    r"\bje\b",
    r"\btu\b",
    r"\bbonjour\b",
    r"\bmerci\b",
    r"\bs(?:'| )il\b",
)

ENGLISH_PATTERNS = (
    r"\bwhat\b",
    r"\bhow\b",
    r"\bwhy\b",
    r"\bcan you\b",
    r"\bcould you\b",
    r"\bwould you\b",
    r"\bplease\b",
    r"\bhello\b",
    r"\bthanks\b",
)


def _normalize_text(text: str) -> str:
    return (
        text.lower()
        .replace("’", "'")
        .replace("`", "'")
        .replace("´", "'")
        .strip()
    )


def detect_language(text: str) -> str:
    if not text or not text.strip():
        return "fr"

    lower = _normalize_text(text)

    # Strong French signal: accented latin characters.
    if re.search(r"[\u00C0-\u017F]", lower):
        return "fr"

    fr_pattern_score = sum(1 for pattern in FRENCH_PATTERNS if re.search(pattern, lower))
    en_pattern_score = sum(1 for pattern in ENGLISH_PATTERNS if re.search(pattern, lower))

    words = re.findall(r"[a-zA-Z']+", lower)
    if not words:
        return "fr"

    fr_score = sum(1 for word in words if word in FRENCH_MARKERS)
    en_score = sum(1 for word in words if word in ENGLISH_MARKERS)

    fr_total = fr_score + (2 * fr_pattern_score)
    en_total = en_score + (2 * en_pattern_score)

    # Bias toward French for tie/near-tie to keep UX consistent.
    if en_total >= fr_total + 2:
        return "en"
    return "fr"
