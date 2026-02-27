import type { Idea } from "./auth";
import { apiJson } from "./api";

export interface DomainOption {
  value: string;
  label: string;
}

interface IdeaApi {
  id: number;
  input_text: string;
  domain: string | null;
  generated_content: {
    domain?: string | null;
    suggestions?: string[];
    creative_variants?: string[];
    variants?: string[];
    inspirations?: string[];
    simple_plan?: string[];
    plan?: string[];
    recommendations?: string[];
  };
  exported: boolean;
  created_at: string;
  updated_at: string;
}

interface ExportTextResponse {
  idea_id: number;
  text: string;
}

const DOMAIN_OPTIONS: DomainOption[] = [
  { value: "art", label: "Art" },
  { value: "science", label: "Science" },
  { value: "business", label: "Business" },
  { value: "loisirs", label: "Loisirs" },
  { value: "education", label: "Education" },
  { value: "other", label: "Autre" },
];

const DOMAIN_LABELS = new Map(DOMAIN_OPTIONS.map((option) => [option.value, option.label]));

const listOrEmpty = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item));
};

const normalizeIdea = (apiIdea: IdeaApi): Idea => {
  const generated = apiIdea.generated_content || {};

  return {
    id: apiIdea.id,
    input_text: apiIdea.input_text,
    domain: apiIdea.domain || generated.domain || "other",
    generated_content: {
      suggestions: listOrEmpty(generated.suggestions),
      variants: listOrEmpty(generated.creative_variants ?? generated.variants),
      plan: listOrEmpty(generated.simple_plan ?? generated.plan),
      recommendations: listOrEmpty(generated.recommendations),
      inspirations: listOrEmpty(generated.inspirations),
    },
    created_at: apiIdea.created_at,
    updated_at: apiIdea.updated_at,
    exported: apiIdea.exported,
  };
};

export const getDomains = (): DomainOption[] => DOMAIN_OPTIONS;

export const getDomainLabel = (domain: string | null | undefined): string => {
  if (!domain) return "Autre";
  return DOMAIN_LABELS.get(domain) || domain;
};

export const detectDomain = (input: string): string => {
  const lower = input.toLowerCase();
  if (/art|creativ|peinture|musique|cinema/.test(lower)) return "art";
  if (/science|innovation|recherche|labo/.test(lower)) return "science";
  if (/business|entreprise|startup|marketing|vente/.test(lower)) return "business";
  if (/loisir|divertissement|jeu|sport/.test(lower)) return "loisirs";
  if (/education|apprentissage|cours|formation|ecole/.test(lower)) return "education";
  return "other";
};

export const generateIdeas = async (inputText: string, domain?: string): Promise<Idea> => {
  const payload = domain
    ? { input_text: inputText, domain }
    : { input_text: inputText };

  const idea = await apiJson<IdeaApi>("/api/ideas/generate/", {
    method: "POST",
    body: payload,
  });

  return normalizeIdea(idea);
};

export const getUserIdeas = async (): Promise<Idea[]> => {
  const ideas = await apiJson<IdeaApi[]>("/api/ideas/", { method: "GET" });
  return ideas.map(normalizeIdea);
};

export const deleteIdea = async (ideaId: number): Promise<void> => {
  await apiJson<null>(`/api/ideas/${ideaId}/`, { method: "DELETE" });
};

export const exportIdeaAsText = async (ideaId: number): Promise<string> => {
  const result = await apiJson<ExportTextResponse>(
    `/api/exports/ideas/${ideaId}/text/`,
    { method: "GET" },
  );
  return result.text;
};

