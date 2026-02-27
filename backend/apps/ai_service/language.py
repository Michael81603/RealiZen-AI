import re


FRENCH_MARKERS = {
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
    "nous",
    "vous",
}

ENGLISH_MARKERS = {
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
    "we",
    "you",
}


def detect_language(text: str) -> str:
    if not text:
        return "fr"

    lower = text.lower()

    # Strong French signal: accented chars and French apostrophes.
    if re.search(r"[àâçéèêëîïôûùüÿœæ]", lower) or re.search(r"\b(l'|d'|qu')", lower):
        return "fr"

    words = re.findall(r"[a-zA-Z']+", lower)
    if not words:
        return "fr"

    fr_score = sum(1 for w in words if w in FRENCH_MARKERS)
    en_score = sum(1 for w in words if w in ENGLISH_MARKERS)

    if en_score > fr_score:
        return "en"
    return "fr"

