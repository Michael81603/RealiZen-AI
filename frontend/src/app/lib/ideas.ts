import type { Idea } from "./auth";
import { ApiError, apiJson, getStoredTokens } from "./api";

export interface DomainOption {
  value: string;
  label: string;
}

interface IdeaApi {
  id: number;
  input_text: string;
  domain: string | null;
  conversation_id?: number | null;
  generated_content: {
    answer?: string;
    direct_answer?: string;
    response?: string;
    final_answer?: string;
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

interface ExportConversationTextResponse {
  conversation_id: number;
  text: string;
}

interface ConversationMessageApi {
  id: number;
  role: "user" | "assistant";
  content: string;
  idea?: IdeaApi | null;
  created_at: string;
}

interface ConversationApi {
  id: number;
  title: string;
  domain: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
  messages?: ConversationMessageApi[];
}

interface ConversationLatestResponse {
  conversation: ConversationApi | null;
}

interface StreamDonePayloadApi {
  conversation: ConversationApi;
  message: ConversationMessageApi;
  idea: IdeaApi;
}

export interface ConversationMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  idea: Idea | null;
}

export interface Conversation {
  id: number;
  title: string;
  domain: string | null;
  message_count: number;
  created_at: string;
  updated_at: string;
  messages: ConversationMessage[];
}

export interface StreamConversationParams {
  question: string;
  domain?: string;
  conversationId?: number | null;
  signal?: AbortSignal;
}

export interface StreamConversationResult {
  conversation: Conversation;
  message: ConversationMessage;
  idea: Idea;
}

const metaEnv = (import.meta as { env?: Record<string, string> }).env;
const API_BASE_URL = metaEnv?.VITE_API_BASE_URL
  ? metaEnv.VITE_API_BASE_URL.replace(/\/+$/, "")
  : "";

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
    conversation_id: apiIdea.conversation_id ?? null,
    generated_content: {
      answer:
        typeof generated.answer === "string"
          ? generated.answer
          : typeof generated.direct_answer === "string"
          ? generated.direct_answer
          : typeof generated.response === "string"
          ? generated.response
          : typeof generated.final_answer === "string"
          ? generated.final_answer
          : undefined,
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

const normalizeConversationMessage = (message: ConversationMessageApi): ConversationMessage => ({
  id: message.id,
  role: message.role,
  content: message.content,
  created_at: message.created_at,
  idea: message.idea ? normalizeIdea(message.idea) : null,
});

const normalizeConversation = (conversation: ConversationApi): Conversation => ({
  id: conversation.id,
  title: conversation.title,
  domain: conversation.domain,
  message_count: conversation.message_count,
  created_at: conversation.created_at,
  updated_at: conversation.updated_at,
  messages: (conversation.messages ?? []).map(normalizeConversationMessage),
});

const buildUrl = (path: string): string => {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE_URL}${path}`;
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

export const exportConversationAsText = async (conversationId: number): Promise<string> => {
  const result = await apiJson<ExportConversationTextResponse>(
    `/api/ideas/conversations/${conversationId}/export-text/`,
    { method: "GET" },
  );
  return result.text;
};

export const getLatestConversation = async (): Promise<Conversation | null> => {
  const result = await apiJson<ConversationLatestResponse>(
    "/api/ideas/conversations/latest/",
    { method: "GET" },
  );
  return result.conversation ? normalizeConversation(result.conversation) : null;
};

export const getConversationById = async (conversationId: number): Promise<Conversation> => {
  const result = await apiJson<ConversationApi>(
    `/api/ideas/conversations/${conversationId}/`,
    { method: "GET" },
  );
  return normalizeConversation(result);
};

const parseEventChunk = (rawEvent: string): { event: string; data: string } | null => {
  const lines = rawEvent.split("\n");
  let event = "message";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
      continue;
    }
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (!dataLines.length) return null;
  return { event, data: dataLines.join("\n") };
};

export const streamConversationReply = async (
  params: StreamConversationParams,
  callbacks: { onChunk?: (chunk: string) => void } = {},
): Promise<StreamConversationResult> => {
  const tokens = getStoredTokens();
  const headers = new Headers({ "Content-Type": "application/json" });
  if (tokens?.access) headers.set("Authorization", `Bearer ${tokens.access}`);

  const payload = {
    question: params.question,
    domain: params.domain,
    conversation_id: params.conversationId ?? undefined,
  };

  let response: Response;
  try {
    response = await fetch(buildUrl("/api/ideas/conversations/stream/"), {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: params.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("Generation interrompue.", 0, null);
    }
    throw new ApiError(
      error instanceof Error && error.message
        ? `Impossible de joindre le backend (${error.message})`
        : "Impossible de joindre le backend.",
      0,
      null,
    );
  }

  if (!response.ok) {
    const raw = await response.text();
    let details: unknown = raw || null;
    if (raw) {
      try {
        details = JSON.parse(raw);
      } catch {
        details = raw;
      }
    }
    const message =
      typeof details === "object" && details !== null && "detail" in details
        ? String((details as { detail?: unknown }).detail)
        : typeof details === "string" && details.trim()
        ? details
        : "Erreur pendant le streaming.";
    throw new ApiError(message, response.status, details);
  }

  if (!response.body) {
    throw new ApiError("Flux vide recu du backend.", response.status, null);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let donePayload: StreamDonePayloadApi | null = null;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let separatorIndex = buffer.indexOf("\n\n");
      while (separatorIndex !== -1) {
        const rawEvent = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);

        const parsedEvent = parseEventChunk(rawEvent);
        if (parsedEvent) {
          let data: unknown;
          try {
            data = JSON.parse(parsedEvent.data);
          } catch {
            data = null;
          }

          if (parsedEvent.event === "chunk" && data && typeof data === "object") {
            const text = String((data as { text?: unknown }).text ?? "");
            if (text) callbacks.onChunk?.(text);
          }

          if (parsedEvent.event === "error" && data && typeof data === "object") {
            const message = String((data as { message?: unknown }).message ?? "Erreur streaming.");
            throw new ApiError(message, response.status, data);
          }

          if (parsedEvent.event === "done" && data && typeof data === "object") {
            donePayload = data as StreamDonePayloadApi;
          }
        }

        separatorIndex = buffer.indexOf("\n\n");
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("Generation interrompue.", 0, null);
    }
    throw error;
  }

    if (!donePayload) {
      throw new ApiError("Le flux s'est termine sans reponse complete.", response.status, null);
    }

  return {
    conversation: normalizeConversation(donePayload.conversation),
    message: normalizeConversationMessage(donePayload.message),
    idea: normalizeIdea(donePayload.idea),
  };
};
