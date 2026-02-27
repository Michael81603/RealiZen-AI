from .language import detect_language


def _dedupe_keep_order(items):
    out = []
    seen = set()
    for item in items:
        text = " ".join(str(item).strip().split())
        if not text:
            continue
        key = text.casefold()
        if key in seen:
            continue
        seen.add(key)
        out.append(text)
    return out


def _extract_list(data, *keys):
    if not isinstance(data, dict):
        return []

    for key in keys:
        value = data.get(key)
        if isinstance(value, list):
            return value
    return []


def _is_business_focus(input_text: str) -> bool:
    lower = input_text.lower()
    keywords = [
        "business",
        "busness",
        "entreprise",
        "startup",
        "client",
        "clients",
        "vente",
        "sales",
        "marketing",
        "revenu",
        "revenue",
        "pricing",
        "offre",
        "offer",
        "market",
        "marche",
    ]
    return any(word in lower for word in keywords)


def _fallback_sets(language: str, input_text: str):
    topic = input_text.strip() or ("ce projet" if language == "fr" else "this project")
    business_focus = _is_business_focus(input_text)

    if language == "en":
        if business_focus:
            return {
                "suggestions": [
                    f"Define one clear customer segment for '{topic}' and describe its top pain point in one sentence.",
                    f"Build a simple value proposition for '{topic}' with one measurable promise.",
                    f"Create a small MVP offer for '{topic}' that can be tested in under 2 weeks.",
                    f"Choose one acquisition channel (content, ads, outreach, or referrals) for '{topic}' and run one focused experiment.",
                    f"Set a basic pricing hypothesis for '{topic}' and validate willingness to pay with real prospects.",
                ],
                "creative_variants": [
                    "Low-cost starter offer with quick onboarding",
                    "Premium done-for-you service with strong support",
                    "Community-led model with member-generated value",
                    "Subscription model with monthly outcomes and coaching",
                ],
                "inspirations": [
                    "Study competitors with weak retention and improve the onboarding flow.",
                    "Borrow proven playbooks from a nearby industry and adapt them.",
                    "Interview recent buyers to identify emotional buying triggers.",
                    "Analyze one successful niche creator-business and reverse-engineer its offer ladder.",
                ],
                "simple_plan": [
                    "Define target customer and painful problem to solve.",
                    "Design a concise offer and landing page.",
                    "Acquire the first 20 qualified leads.",
                    "Run customer calls and collect objections.",
                    "Adjust offer, pricing, and positioning from feedback.",
                ],
                "recommendations": [
                    "Track weekly metrics: leads, conversion, CAC, retention.",
                    "Use customer language directly in messaging and sales pages.",
                    "Reduce scope and ship a test faster instead of waiting for perfection.",
                    "Create one repeatable sales script and improve it every week.",
                    "Protect cash flow by prioritizing fast-revenue activities first.",
                ],
            }

        return {
            "suggestions": [
                f"Break '{topic}' into one specific user problem and one expected outcome.",
                f"Create a rapid prototype for '{topic}' and test it with 5 users.",
                f"Design two positioning angles for '{topic}' and compare response rates.",
                f"List top implementation risks for '{topic}' and define mitigations.",
                f"Set one 30-day success metric for '{topic}' and review weekly.",
            ],
            "creative_variants": [
                "Lean practical version",
                "Premium high-touch version",
                "Community-powered version",
                "Automation-first version",
            ],
            "inspirations": [
                "Observe how expert practitioners frame the same problem.",
                "Review customer complaints in similar products.",
                "Map user journey friction points from discovery to result.",
                "Use analogy from another domain to reframe the concept.",
            ],
            "simple_plan": [
                "Clarify scope and expected value.",
                "Draft a minimal prototype.",
                "Test quickly with target users.",
                "Collect feedback and identify patterns.",
                "Iterate and publish next version.",
            ],
            "recommendations": [
                "Stay close to real user feedback.",
                "Keep each iteration small and measurable.",
                "Document assumptions and decisions.",
                "Prioritize impact over feature volume.",
                "Review progress every week with clear metrics.",
            ],
        }

    # French
    if business_focus:
        return {
            "suggestions": [
                f"Definis un segment client tres precis pour '{topic}' et formule son probleme principal en une phrase.",
                f"Construis une proposition de valeur simple pour '{topic}' avec une promesse mesurable.",
                f"Cree une offre MVP de '{topic}' testable en moins de 2 semaines.",
                f"Choisis un canal d'acquisition principal (contenu, pub, prospection, referral) et lance un test cible.",
                f"Fixe une hypothese de prix pour '{topic}' et valide la volonte de payer avec de vrais prospects.",
            ],
            "creative_variants": [
                "Offre d'entree accessible avec mise en route rapide",
                "Offre premium accompagnee avec support fort",
                "Modele communautaire base sur l'engagement des membres",
                "Modele abonnement avec resultats mensuels",
            ],
            "inspirations": [
                "Analyse des concurrents qui convertissent mal et ameliore leur parcours.",
                "Adaptation d'une methode qui fonctionne dans un secteur voisin.",
                "Entretiens clients pour identifier les declencheurs d'achat.",
                "Etude d'un business de niche rentable et de sa structure d'offre.",
            ],
            "simple_plan": [
                "Definir la cible et le probleme prioritaire.",
                "Concevoir une offre claire et une page de presentation.",
                "Trouver les 20 premiers prospects qualifies.",
                "Mener des appels clients et noter les objections.",
                "Ajuster positionnement, offre et prix selon les retours.",
            ],
            "recommendations": [
                "Suivre chaque semaine: leads, conversion, cout d'acquisition, retention.",
                "Reutiliser les mots exacts des clients dans le marketing.",
                "Lancer petit et vite au lieu d'attendre une version parfaite.",
                "Formaliser un script de vente et l'ameliorer chaque semaine.",
                "Prioriser les actions qui generent du cash rapidement.",
            ],
        }

    return {
        "suggestions": [
            f"Decoupe '{topic}' en un probleme utilisateur precis et un resultat attendu.",
            f"Cree un prototype rapide de '{topic}' et teste-le avec 5 utilisateurs.",
            f"Formule deux angles de positionnement pour '{topic}' et compare leur impact.",
            f"Liste les risques principaux de '{topic}' et prepare des actions de mitigation.",
            f"Definis un indicateur de succes a 30 jours pour '{topic}' et suis-le chaque semaine.",
        ],
        "creative_variants": [
            "Version minimaliste et operationnelle",
            "Version premium avec accompagnement",
            "Version communautaire participative",
            "Version automatisee orientee efficacite",
        ],
        "inspirations": [
            "Observer comment les experts cadrent ce probleme.",
            "Analyser les plaintes clients sur des offres similaires.",
            "Cartographier les frictions du parcours utilisateur complet.",
            "Transposer une logique d'un autre secteur au meme besoin.",
        ],
        "simple_plan": [
            "Clarifier le perimetre et la valeur attendue.",
            "Concevoir une maquette simple.",
            "Tester rapidement avec la cible.",
            "Collecter les retours et identifier les motifs communs.",
            "Iterer puis publier une version amelioree.",
        ],
        "recommendations": [
            "Rester au contact de retours utilisateurs reels.",
            "Garder des iterations courtes et mesurables.",
            "Documenter hypotheses, decisions et resultats.",
            "Prioriser l'impact avant le volume de fonctionnalites.",
            "Faire une revue hebdomadaire sur des KPI clairs.",
        ],
    }


def _merge_with_fallback(value, fallback, minimum_items, language, input_text):
    generated = _dedupe_keep_order(value if isinstance(value, list) else [])
    fallback_clean = _dedupe_keep_order(fallback)

    combined = generated.copy()
    seen = {item.casefold() for item in combined}
    for item in fallback_clean:
        key = item.casefold()
        if key in seen:
            continue
        combined.append(item)
        seen.add(key)

    while len(combined) < minimum_items:
        idx = len(combined) + 1
        if language == "en":
            extra = f"Action {idx}: apply this idea to '{input_text}' with one measurable target."
        else:
            extra = f"Action {idx}: applique cette idee a '{input_text}' avec un objectif mesurable."
        if extra.casefold() not in seen:
            combined.append(extra)
            seen.add(extra.casefold())

    return combined


def normalize_output(data: dict, input_text: str, domain: str | None):
    payload = data if isinstance(data, dict) else {}
    domain_value = payload.get("domain") or domain or "general"
    language = detect_language(input_text)
    fallback = _fallback_sets(language=language, input_text=input_text)

    minimum_items = {
        "suggestions": 5,
        "creative_variants": 4,
        "inspirations": 4,
        "simple_plan": 5,
        "recommendations": 5,
    }

    suggestions_raw = _extract_list(payload, "suggestions", "main_suggestions", "ideas")
    variants_raw = _extract_list(payload, "creative_variants", "variants", "options")
    inspirations_raw = _extract_list(payload, "inspirations", "references", "examples")
    plan_raw = _extract_list(payload, "simple_plan", "plan", "roadmap", "action_plan")
    recommendations_raw = _extract_list(payload, "recommendations", "advice", "tips", "next_steps")

    return {
        "domain": domain_value,
        "suggestions": _merge_with_fallback(
            suggestions_raw, fallback["suggestions"], minimum_items["suggestions"], language, input_text
        ),
        "creative_variants": _merge_with_fallback(
            variants_raw, fallback["creative_variants"], minimum_items["creative_variants"], language, input_text
        ),
        "inspirations": _merge_with_fallback(
            inspirations_raw, fallback["inspirations"], minimum_items["inspirations"], language, input_text
        ),
        "simple_plan": _merge_with_fallback(
            plan_raw, fallback["simple_plan"], minimum_items["simple_plan"], language, input_text
        ),
        "recommendations": _merge_with_fallback(
            recommendations_raw, fallback["recommendations"], minimum_items["recommendations"], language, input_text
        ),
    }

