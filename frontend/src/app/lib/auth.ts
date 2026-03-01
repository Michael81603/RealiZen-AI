import { ApiError, apiJson, clearStoredTokens, getStoredTokens, setStoredTokens } from "./api";

const CURRENT_USER_KEY = "realizen_user";

export interface User {
  id: number;
  username: string;
  email: string;
  date_joined?: string;
}

export interface Idea {
  id: number;
  input_text: string;
  domain: string | null;
  conversation_id?: number | null;
  generated_content: {
    answer?: string;
    suggestions: string[];
    variants: string[];
    plan?: string[];
    recommendations?: string[];
    inspirations?: string[];
  };
  created_at: string;
  updated_at?: string;
  exported: boolean;
}

interface LoginResponse {
  access: string;
  refresh: string;
}

const setCurrentUser = (user: User | null) => {
  if (!user) {
    localStorage.removeItem(CURRENT_USER_KEY);
    return;
  }
  localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
};

export const getCurrentUser = (): User | null => {
  const raw = localStorage.getItem(CURRENT_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    localStorage.removeItem(CURRENT_USER_KEY);
    return null;
  }
};

export const fetchCurrentUser = async (): Promise<User> => {
  const user = await apiJson<User>("/api/auth/me/", { method: "GET" });
  setCurrentUser(user);
  return user;
};

export const login = async (username: string, password: string): Promise<User> => {
  const identifier = username.trim();
  const attempts = [identifier];

  // Tolerance utile si l'utilisateur saisit un email alors que l'API attend un username.
  if (identifier.includes("@")) {
    attempts.push(identifier.split("@")[0]);
  }

  let lastError: unknown = null;

  for (const attempt of Array.from(new Set(attempts)).filter(Boolean)) {
    try {
      const tokens = await apiJson<LoginResponse>(
        "/api/auth/login/",
        {
          method: "POST",
          body: { username: attempt, password },
        },
        { auth: false },
      );

      setStoredTokens(tokens);
      return fetchCurrentUser();
    } catch (error) {
      lastError = error;
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Identifiants invalides");
};

export const register = async (
  username: string,
  email: string,
  password: string,
): Promise<User> => {
  const cleanUsername = username.trim();
  const cleanEmail = email.trim().toLowerCase();

  await apiJson<User>(
    "/api/auth/register/",
    {
      method: "POST",
      body: { username: cleanUsername, email: cleanEmail, password },
    },
    { auth: false },
  );

  return login(cleanUsername, password);
};

export const logout = () => {
  setCurrentUser(null);
  clearStoredTokens();
};

export const isAuthenticated = (): boolean => {
  const tokens = getStoredTokens();
  return Boolean(tokens?.access && tokens.refresh);
};
