from .language import detect_language


def build_prompt(input_text: str, domain: str | None):
    domain_value = domain or 'general'
    language = detect_language(input_text)
    target_language = "French" if language == "fr" else "English"

    return f'''You are a creativity assistant.
Detect the language of the user input and write ALL text fields in {target_language}.
If the input is in French, respond in French.
If the input is in English, respond in English.

Return ONLY a valid JSON object with keys:
- domain
- suggestions (array of strings)
- creative_variants (array of strings)
- inspirations (array of strings)
- simple_plan (array of strings)
- recommendations (array of strings)

Quality constraints:
- suggestions: at least 5 concrete suggestions
- creative_variants: at least 4 variants
- inspirations: at least 4 inspiration points
- simple_plan: at least 5 clear steps
- recommendations: at least 5 practical recommendations
- avoid overly short generic phrases
- do not repeat the same sentence
- make every bullet actionable and specific to user input

User input: {input_text}
Domain: {domain_value}
'''
