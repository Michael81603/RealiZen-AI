import json


SECTION_ORDER = [
    "title",
    "domain",
    "suggestions",
    "creative_variants",
    "inspirations",
    "simple_plan",
    "recommendations",
]

SECTION_LABELS = {
    "title": "Title",
    "domain": "Domain",
    "suggestions": "Suggestions",
    "creative_variants": "Creative Variants",
    "inspirations": "Inspirations",
    "simple_plan": "Simple Plan",
    "recommendations": "Recommendations",
}


def _normalize_scalar(value):
    if value is None:
        return ""
    return str(value).strip()


def _render_section(label: str, value):
    lines = []
    if isinstance(value, list):
        lines.append(f"{label}:")
        for item in value:
            lines.append(f"- {_normalize_scalar(item)}")
        return lines

    if isinstance(value, dict):
        lines.append(f"{label}:")
        for key, item in value.items():
            if isinstance(item, list):
                lines.append(f"- {key}:")
                for sub_item in item:
                    lines.append(f"  - {_normalize_scalar(sub_item)}")
            else:
                lines.append(f"- {key}: {_normalize_scalar(item)}")
        return lines

    scalar = _normalize_scalar(value)
    if scalar:
        lines.append(f"{label}: {scalar}")
    return lines


def build_idea_text(idea):
    generated = idea.generated_content or {}
    lines = [
        "RealiZen-AI",
        f"Idea #{idea.id}",
        f"Domain: {idea.domain or 'N/A'}",
        "",
        "Input:",
        idea.input_text,
        "",
    ]

    for key in SECTION_ORDER:
        if key in generated:
            label = SECTION_LABELS.get(key, key.replace("_", " ").title())
            section_lines = _render_section(label, generated[key])
            if section_lines:
                lines.extend(section_lines)
                lines.append("")

    extra_keys = [k for k in generated.keys() if k not in SECTION_ORDER]
    for key in extra_keys:
        label = key.replace("_", " ").title()
        section_lines = _render_section(label, generated[key])
        if section_lines:
            lines.extend(section_lines)
            lines.append("")

    if len(lines) <= 8:
        lines.append("Generated Content (raw JSON):")
        lines.append(json.dumps(generated, ensure_ascii=False, indent=2))

    return "\n".join(lines).strip() + "\n"
