const metaEnv = (import.meta as { env?: Record<string, string> }).env;
const API_BASE_URL = metaEnv?.VITE_API_BASE_URL
  ? metaEnv.VITE_API_BASE_URL.replace(/\/+$/, "")
  : "";

const ACCESS_TOKEN_KEY = "realizen_access_token";
const REFRESH_TOKEN_KEY = "realizen_refresh_token";

export type ApiResponseType = "json" | "text" | "blob";
export type ApiRequestInit = Omit<RequestInit, "body"> & { body?: unknown };

export interface AuthTokens {
  access: string;
  refresh: string;
}

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

const NETWORK_ERROR_MESSAGE =
  "Impossible de joindre le backend. Verifie que le serveur Django tourne et que l'URL API est correcte.";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const firstValidationMessage = (details: unknown): string | null => {
  if (!isObject(details)) return null;

  if (typeof details.detail === "string") return details.detail;

  if (Array.isArray(details.non_field_errors) && details.non_field_errors.length > 0) {
    return String(details.non_field_errors[0]);
  }

  for (const value of Object.values(details)) {
    if (Array.isArray(value) && value.length > 0) {
      return String(value[0]);
    }
    if (typeof value === "string" && value.trim()) {
      return value;
    }
  }

  return null;
};

const buildUrl = (path: string): string => {
  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  return `${API_BASE_URL}${path}`;
};

export const getStoredTokens = (): AuthTokens | null => {
  const access = localStorage.getItem(ACCESS_TOKEN_KEY);
  const refresh = localStorage.getItem(REFRESH_TOKEN_KEY);
  if (!access || !refresh) return null;
  return { access, refresh };
};

export const setStoredTokens = (tokens: AuthTokens | null) => {
  if (!tokens) {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    return;
  }
  localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access);
  localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh);
};

export const clearStoredTokens = () => {
  setStoredTokens(null);
};

const refreshAccessToken = async (refreshToken: string): Promise<string | null> => {
  try {
    const response = await fetch(buildUrl("/api/auth/refresh/"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: refreshToken }),
    });

    if (!response.ok) {
      clearStoredTokens();
      return null;
    }

    const data = (await response.json()) as { access?: string };
    if (!data.access) {
      clearStoredTokens();
      return null;
    }

    const current = getStoredTokens();
    if (!current) {
      clearStoredTokens();
      return null;
    }

    setStoredTokens({ access: data.access, refresh: current.refresh });
    return data.access;
  } catch {
    clearStoredTokens();
    return null;
  }
};

const parseError = async (response: Response): Promise<ApiError> => {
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
    firstValidationMessage(details) ||
    (typeof details === "string" && details.trim() ? details : null) ||
    `Erreur API (${response.status})`;

  return new ApiError(message, response.status, details);
};

const request = async <T>(
  path: string,
  init: ApiRequestInit = {},
  options: { auth?: boolean; responseType?: ApiResponseType; retry?: boolean } = {},
): Promise<T> => {
  const { auth = true, responseType = "json", retry = true } = options;

  const headers = new Headers(init.headers || {});
  const hasBody = init.body !== undefined && init.body !== null;
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;

  if (hasBody && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (auth) {
    const tokens = getStoredTokens();
    if (tokens?.access) {
      headers.set("Authorization", `Bearer ${tokens.access}`);
    }
  }

  const payload =
    hasBody && !isFormData && typeof init.body !== "string"
      ? JSON.stringify(init.body)
      : init.body;

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...init,
      headers,
      body: payload,
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error && error.message ? `${NETWORK_ERROR_MESSAGE} (${error.message})` : NETWORK_ERROR_MESSAGE,
      0,
      null,
    );
  }

  if (response.status === 401 && auth && retry) {
    const tokens = getStoredTokens();
    if (!tokens?.refresh) {
      clearStoredTokens();
      throw await parseError(response);
    }

    const newAccess = await refreshAccessToken(tokens.refresh);
    if (!newAccess) {
      throw await parseError(response);
    }

    return request<T>(path, init, { auth, responseType, retry: false });
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) {
    return null as T;
  }

  if (responseType === "blob") {
    return (await response.blob()) as T;
  }

  if (responseType === "text") {
    return (await response.text()) as T;
  }

  return (await response.json()) as T;
};

export const apiJson = <T>(
  path: string,
  init: ApiRequestInit = {},
  options: { auth?: boolean } = {},
) => request<T>(path, init, { ...options, responseType: "json" });

export const apiText = (
  path: string,
  init: ApiRequestInit = {},
  options: { auth?: boolean } = {},
) => request<string>(path, init, { ...options, responseType: "text" });

export const apiBlob = (
  path: string,
  init: ApiRequestInit = {},
  options: { auth?: boolean } = {},
) => request<Blob>(path, init, { ...options, responseType: "blob" });
