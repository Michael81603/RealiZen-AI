IDEA_SCHEMA = {
    "type": "object",
    "properties": {
        "domain": {
            "type": "string",
            "enum": ["art", "science", "business", "loisirs", "education", "other"],
        },
        "answer": {"type": "string"},
        "suggestions": {"type": "array", "items": {"type": "string"}},
        "creative_variants": {"type": "array", "items": {"type": "string"}},
        "inspirations": {"type": "array", "items": {"type": "string"}},
        "simple_plan": {"type": "array", "items": {"type": "string"}},
        "recommendations": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "domain",
        "answer",
        "suggestions",
        "creative_variants",
        "inspirations",
        "simple_plan",
        "recommendations",
    ],
    "additionalProperties": False,
}
