import re

from .language import detect_language


SUPPORTED_DOMAINS = {"art", "science", "business", "loisirs", "education", "other"}

MIN_ITEMS = {
    "suggestions": 2,
    "creative_variants": 2,
    "inspirations": 2,
    "simple_plan": 3,
    "recommendations": 2,
}

GENERIC_MARKERS_FR = (
    "idee principale autour de",
    "variante a",
    "variante b",
    "variante c",
    "action 1",
    "action 2",
)

GENERIC_MARKERS_EN = (
    "main concept around",
    "variant a",
    "variant b",
    "variant c",
    "action 1",
    "action 2",
)

STOPWORDS_FR = {
    "alors",
    "avec",
    "avoir",
    "aussi",
    "cette",
    "comme",
    "dans",
    "des",
    "donc",
    "elle",
    "elles",
    "entre",
    "etre",
    "faire",
    "idee",
    "projet",
    "veux",
    "veut",
    "vouloir",
    "creer",
    "createur",
    "application",
    "appli",
    "leur",
    "leurs",
    "mais",
    "meme",
    "nous",
    "pour",
    "plus",
    "sans",
    "sera",
    "sont",
    "sur",
    "tout",
    "tous",
    "tres",
    "une",
    "vous",
    "quoi",
    "quel",
    "quelle",
    "quels",
    "quelles",
    "comment",
    "pourquoi",
}

STOPWORDS_EN = {
    "about",
    "after",
    "also",
    "and",
    "because",
    "before",
    "between",
    "could",
    "from",
    "have",
    "into",
    "just",
    "more",
    "need",
    "other",
    "idea",
    "project",
    "build",
    "create",
    "app",
    "over",
    "should",
    "than",
    "that",
    "their",
    "there",
    "they",
    "this",
    "very",
    "want",
    "with",
    "would",
    "your",
    "what",
    "which",
    "who",
    "when",
    "where",
    "how",
    "why",
    "define",
    "meaning",
}


def _clean_text(value):
    return " ".join(str(value).strip().split())


def _clean_multiline_text(value):
    if value is None:
        return ""

    text = str(value).replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return ""

    lines = []
    for raw_line in text.split("\n"):
        line = " ".join(raw_line.strip().split())
        if line:
            lines.append(line)
    return "\n".join(lines)


def _list_from_text(value):
    text = _clean_multiline_text(value)
    if not text:
        return []

    normalized = re.sub(r"\[[^\]]+\]\s*", "\n", text)
    normalized = re.sub(r"(?:^|\n)\s*[-*]\s*", "\n", normalized)
    normalized = re.sub(r"(?:^|\n)\s*\d+[.)]\s*", "\n", normalized)

    chunks = [chunk.strip() for chunk in re.split(r"\n|;", normalized) if chunk.strip()]
    if len(chunks) == 1:
        sentence_split = [chunk.strip() for chunk in re.split(r"\.\s+(?=[A-Za-z0-9])", normalized) if chunk.strip()]
        if len(sentence_split) > 1:
            chunks = sentence_split

    return [_clean_text(chunk) for chunk in chunks if _clean_text(chunk)]


def _normalize_domain(domain):
    if not domain:
        return "other"

    value = _clean_text(domain).lower()
    alias = {
        "general": "other",
        "loisir": "loisirs",
        "edu": "education",
        "ecommerce": "business",
        "e-commerce": "business",
        "commerce": "business",
        "entreprise": "business",
        "startup": "business",
    }
    value = alias.get(value, value)
    if "business" in value or "commerce" in value or "entreprise" in value:
        return "business"
    if "educ" in value:
        return "education"
    if "art" in value:
        return "art"
    if "science" in value:
        return "science"
    if "loisir" in value:
        return "loisirs"
    return value if value in SUPPORTED_DOMAINS else "other"


def _dedupe_keep_order(items):
    out = []
    seen = set()
    for item in items:
        text = _clean_text(item)
        if not text:
            continue
        key = text.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(text)
    return out


def _extract_list(payload, *keys):
    if not isinstance(payload, dict):
        return []

    for key in keys:
        value = payload.get(key)
        if isinstance(value, list):
            return value
        if isinstance(value, str):
            return _list_from_text(value)
    return []


def _extract_text(payload, *keys):
    if not isinstance(payload, dict):
        return ""

    for key in keys:
        value = payload.get(key)
        if isinstance(value, str):
            cleaned = _clean_multiline_text(value)
            if cleaned:
                return cleaned
    return ""


def _is_generic_item(text, input_text, language):
    item = _clean_text(text).casefold()
    if not item:
        return True

    question = _clean_text(input_text).casefold()
    if question and item == question:
        return True

    markers = GENERIC_MARKERS_EN if language == "en" else GENERIC_MARKERS_FR
    if any(marker in item for marker in markers):
        return True

    # Too short often means low-value placeholder output.
    if len(item.split()) < 3:
        return True

    return False


def _is_low_quality_answer(text, input_text, language):
    answer = _clean_text(text)
    if not answer:
        return True

    lowered = answer.casefold()
    if len(answer.split()) < 8:
        return True

    markers = GENERIC_MARKERS_EN if language == "en" else GENERIC_MARKERS_FR
    if any(marker in lowered for marker in markers):
        return True

    question = _clean_text(input_text).casefold()
    # If answer mostly repeats the question with little transformation, fallback.
    if question and question in lowered and len(lowered.split()) <= max(12, len(question.split()) + 3):
        return True

    return False


def _extract_focus_terms(input_text: str, language: str, limit: int = 3):
    if not input_text:
        return []

    words = re.findall(r"[a-zA-Z0-9']+", input_text.lower())
    if not words:
        return []

    stopwords = STOPWORDS_EN if language == "en" else STOPWORDS_FR
    terms = []
    seen = set()
    for word in words:
        if word in stopwords:
            continue
        if len(word) < 4 or word.isdigit():
            continue
        if word in seen:
            continue
        seen.add(word)
        terms.append(word)
        if len(terms) >= limit:
            break
    return terms


def _focus_phrase(topic: str, terms: list[str], language: str):
    if not terms:
        return topic

    if len(terms) == 1:
        return terms[0]

    joiner = " and " if language == "en" else " et "
    return f"{', '.join(terms[:-1])}{joiner}{terms[-1]}"


def _is_definition_query(input_text: str, language: str):
    text = _clean_text(input_text).casefold()
    if not text:
        return False

    patterns_fr = (
        r"\bc[\' ]?est quoi\b",
        r"\bqu[\' ]est[- ]?ce que\b",
        r"\bdefini(?:s|r)?\b",
        r"\bdefinition\b",
        r"\bexplique(?:-moi)?\b",
        r"\bca veut dire quoi\b",
    )
    patterns_en = (
        r"\bwhat is\b",
        r"\bwhat does .* mean\b",
        r"\bdefine\b",
        r"\bdefinition of\b",
        r"\bexplain\b",
    )

    patterns = patterns_en if language == "en" else patterns_fr
    return any(re.search(pattern, text) for pattern in patterns)


def _extract_definition_topic(input_text: str, language: str):
    text = _clean_text(input_text)
    lowered = text.casefold()

    if language == "en":
        patterns = (
            r"\bwhat is (.+)$",
            r"\bdefinition of (.+)$",
            r"\bdefine (.+)$",
            r"\bexplain (.+)$",
        )
        cleanup = r"^(the|a|an)\s+"
    else:
        patterns = (
            r"\bc[\' ]?est quoi (.+)$",
            r"\bqu[\' ]est[- ]?ce que (.+)$",
            r"\bdefinition de (.+)$",
            r"\bdefini(?:s|r)? (.+)$",
            r"\bexplique(?:-moi)? (.+)$",
        )
        cleanup = r"^(le|la|les|un|une|l[\' ])\s+"

    topic = ""
    for pattern in patterns:
        match = re.search(pattern, lowered)
        if match:
            topic = match.group(1).strip()
            break

    if not topic:
        topic = lowered

    topic = topic.strip(" ?!.,:;\"'()[]{}")
    topic = re.sub(cleanup, "", topic).strip()
    return topic or ("this concept" if language == "en" else "ce concept")


def _definition_fallback(language: str, input_text: str):
    topic = _extract_definition_topic(input_text=input_text, language=language)
    topic_lower = topic.casefold()

    if language == "en":
        if "football" in topic_lower or "soccer" in topic_lower:
            answer = (
                "Football (soccer) is a team sport played 11 vs 11. "
                "Players move the ball mainly with feet, head, or body to score in the opponent goal, "
                "while only the goalkeeper can use hands in normal play."
            )
        else:
            answer = (
                f"'{topic}' can be understood with a simple definition, how it works, and common examples. "
                "If you want, I can give a short or detailed explanation next."
            )

        return {
            "answer": answer,
            "suggestions": [
                f"Ask for a 2-line definition of '{topic}'.",
                f"Ask for one concrete example related to '{topic}'.",
            ],
            "creative_variants": [
                "Beginner version with simple vocabulary.",
                "Detailed version with context and key terms.",
            ],
            "inspirations": [
                "Compare it with a nearby concept to make differences clear.",
                "Use a quick formula: definition, mechanism, example.",
            ],
            "simple_plan": [
                "Give a short definition first.",
                "Explain how it works in simple steps.",
                "Finish with one concrete example.",
            ],
            "recommendations": [
                "Tell me your level: beginner or intermediate.",
                "Tell me if you prefer short or detailed explanations.",
            ],
        }

    if "football" in topic_lower:
        answer = (
            "Le football est un sport collectif joue a 11 contre 11. "
            "Le but est de marquer dans le but adverse avec le pied, la tete ou le corps, "
            "et seul le gardien peut utiliser les mains pendant le jeu."
        )
    else:
        answer = (
            f"'{topic}' peut se comprendre avec une definition simple, son fonctionnement et un exemple concret. "
            "Si tu veux, je peux te donner une version courte ou detaillee."
        )

    return {
        "answer": answer,
        "suggestions": [
            f"Demande une definition en 2 phrases de '{topic}'.",
            f"Demande un exemple concret lie a '{topic}'.",
        ],
        "creative_variants": [
            "Version debutant avec vocabulaire simple.",
            "Version detaillee avec contexte et points clefs.",
        ],
        "inspirations": [
            "Comparer avec un concept proche pour clarifier.",
            "Utiliser le schema definition, mecanisme, exemple.",
        ],
        "simple_plan": [
            "Donner une definition courte.",
            "Expliquer le fonctionnement en etapes.",
            "Illustrer avec un exemple concret.",
        ],
        "recommendations": [
            "Precise ton niveau: debutant ou intermediaire.",
            "Dis si tu veux un resume ou une explication detaillee.",
        ],
    }


def _follow_up_prompt(language: str, input_text: str):
    if _is_definition_query(input_text=input_text, language=language):
        if language == "en":
            return "Do you want a short definition, key rules, or a concrete example?"
        return "Tu veux une definition courte, les regles principales, ou un exemple concret ?"

    if language == "en":
        return "Do you want a quick version or a detailed step-by-step plan?"
    return "Tu veux une version rapide ou un plan detaille et etape par etape ?"


def _append_follow_up_prompt(answer: str, language: str, input_text: str):
    base = _clean_multiline_text(answer)
    prompt = _follow_up_prompt(language=language, input_text=input_text)

    if not base:
        return prompt

    if prompt.casefold() in base.casefold():
        return base

    return f"{base}\n\n{prompt}"


def _fallback_content(language: str, input_text: str, domain: str):
    if _is_definition_query(input_text=input_text, language=language):
        return _definition_fallback(language=language, input_text=input_text)

    topic = input_text.strip() or ("ce sujet" if language == "fr" else "this topic")
    focus_terms = _extract_focus_terms(input_text=input_text, language=language)
    focus = _focus_phrase(topic=topic, terms=focus_terms, language=language)

    if language == "en":
        domain_intro = {
            "art": "creative direction",
            "science": "practical validation",
            "business": "market positioning",
            "loisirs": "user engagement",
            "education": "learning outcomes",
            "other": "clear execution",
        }[domain]
        return {
            "answer": (
                f"Your idea about '{topic}' can move faster with a focus on {domain_intro}. "
                f"I assume you want practical progress quickly, so prioritize {focus} in the first iteration. "
                "Run a 7-day micro-test with one clear success metric, then keep only what users validate."
            ),
            "suggestions": [
                f"Define one measurable objective for '{topic}' before building new features.",
                f"Write a one-paragraph value proposition centered on {focus}.",
                "Interview at least three target users before extending scope.",
            ],
            "creative_variants": [
                f"Lean version of '{topic}' with minimal scope and a fast validation loop.",
                f"Premium version of '{topic}' with deeper personalization and support.",
                "Community co-creation version that evolves through user voting.",
            ],
            "inspirations": [
                f"Review projects in {domain_intro} that achieved traction with simple onboarding.",
                "Collect recurring user pain points from public comments and forums.",
                "Adapt one proven workflow from an adjacent market.",
            ],
            "simple_plan": [
                "Define one primary user profile and one measurable outcome.",
                f"Design a small prototype centered on {focus}.",
                "Test with real users and capture structured feedback.",
                "Prioritize improvements by impact and implementation effort.",
            ],
            "recommendations": [
                "Track assumptions in a simple decision log to avoid repeating mistakes.",
                "Use short release cycles to validate value before adding complexity.",
                "Keep communication concrete: problem, promise, proof.",
            ],
        }

    # French fallback
    domain_intro = {
        "art": "la direction creative",
        "science": "la validation pratique",
        "business": "le positionnement marche",
        "loisirs": "l'engagement utilisateur",
        "education": "les resultats d'apprentissage",
        "other": "l'execution claire",
    }[domain]
    return {
        "answer": (
            f"Ton idee sur '{topic}' peut avancer plus vite en priorisant {domain_intro}. "
            f"Je pars de l'hypothese que tu veux un resultat concret rapidement, donc concentre la premiere iteration sur {focus}. "
            "Lance un micro-test de 7 jours avec un seul indicateur de succes, puis garde uniquement ce que les utilisateurs valident."
        ),
        "suggestions": [
            f"Definis un objectif mesurable pour '{topic}' avant d'ajouter des fonctionnalites.",
            f"Ecris une proposition de valeur courte centree sur {focus}.",
            "Fais au moins trois entretiens utilisateurs avant d'elargir le perimetre.",
        ],
        "creative_variants": [
            f"Version legere de '{topic}' avec perimetre minimal et validation rapide.",
            f"Version premium de '{topic}' avec personnalisation et accompagnement renforce.",
            "Version collaborative co-construite avec retours et votes de la communaute.",
        ],
        "inspirations": [
            f"Observe les projets du domaine {domain_intro} qui ont demarre avec une offre simple.",
            "Analyse les retours publics pour identifier les frustrations recurrentes.",
            "Adapte un processus deja valide dans un domaine voisin.",
        ],
        "simple_plan": [
            "Definir une cible prioritaire et un indicateur de resultat.",
            f"Concevoir un prototype court centre sur {focus}.",
            "Tester avec de vrais utilisateurs et structurer les retours.",
            "Prioriser les ameliorations par impact et effort.",
        ],
        "recommendations": [
            "Note les hypotheses de depart et valide-les a chaque iteration.",
            "Livre des evolutions courtes et frequentes plutot qu'un gros lot.",
            "Garde un message simple: probleme, promesse, preuve.",
        ],
    }


def _merge_with_fallback(value, fallback, min_items):
    generated = _dedupe_keep_order(value if isinstance(value, list) else [])
    if len(generated) >= min_items:
        return generated

    merged = generated.copy()
    seen = {item.casefold() for item in merged}
    fallback_clean = _dedupe_keep_order(fallback)
    if not fallback_clean:
        return merged

    for item in fallback_clean:
        key = item.casefold()
        if key in seen:
            continue
        merged.append(item)
        seen.add(key)
        if len(merged) >= min_items:
            return merged

    i = 0
    while len(merged) < min_items:
        extra = fallback_clean[i % len(fallback_clean)] if fallback_clean else ""
        i += 1
        key = extra.casefold()
        if not extra or key in seen:
            continue
        merged.append(extra)
        seen.add(key)

    return merged


def normalize_output(data: dict, input_text: str, domain: str | None):
    payload = data if isinstance(data, dict) else {}
    language = detect_language(input_text)
    domain_value = _normalize_domain(payload.get("domain") or domain)
    fallback = _fallback_content(language=language, input_text=input_text, domain=domain_value)

    answer = _extract_text(payload, "answer", "direct_answer", "response", "final_answer")
    if _is_low_quality_answer(answer, input_text, language):
        answer = fallback["answer"]
    answer = _append_follow_up_prompt(answer=answer, language=language, input_text=input_text)

    suggestions_raw = _extract_list(payload, "suggestions", "main_suggestions", "ideas")
    variants_raw = _extract_list(payload, "creative_variants", "variants", "options")
    inspirations_raw = _extract_list(payload, "inspirations", "references", "examples")
    plan_raw = _extract_list(payload, "simple_plan", "plan", "roadmap", "action_plan")
    recommendations_raw = _extract_list(payload, "recommendations", "advice", "tips", "next_steps")

    suggestions_raw = [x for x in suggestions_raw if not _is_generic_item(x, input_text, language)]
    variants_raw = [x for x in variants_raw if not _is_generic_item(x, input_text, language)]
    inspirations_raw = [x for x in inspirations_raw if not _is_generic_item(x, input_text, language)]
    plan_raw = [x for x in plan_raw if not _is_generic_item(x, input_text, language)]
    recommendations_raw = [x for x in recommendations_raw if not _is_generic_item(x, input_text, language)]

    return {
        "domain": domain_value,
        "answer": answer,
        "suggestions": _merge_with_fallback(suggestions_raw, fallback["suggestions"], MIN_ITEMS["suggestions"]),
        "creative_variants": _merge_with_fallback(
            variants_raw, fallback["creative_variants"], MIN_ITEMS["creative_variants"]
        ),
        "inspirations": _merge_with_fallback(inspirations_raw, fallback["inspirations"], MIN_ITEMS["inspirations"]),
        "simple_plan": _merge_with_fallback(plan_raw, fallback["simple_plan"], MIN_ITEMS["simple_plan"]),
        "recommendations": _merge_with_fallback(
            recommendations_raw, fallback["recommendations"], MIN_ITEMS["recommendations"]
        ),
    }
