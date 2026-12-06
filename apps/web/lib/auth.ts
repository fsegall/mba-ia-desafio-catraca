const DEFAULT_BACKEND_URL = "http://localhost:4000";

function backendUrl(): string {
  return process.env["NEXT_PUBLIC_BACKEND_URL"] ?? DEFAULT_BACKEND_URL;
}

export type UserRole = "participant" | "organizer";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

export class AuthError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
  }
}

async function postAuth(path: string, body: unknown): Promise<AuthUser> {
  const response = await fetch(`${backendUrl()}${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as { user?: AuthUser; code?: string; message?: string };
  if (!response.ok) {
    throw new AuthError(payload.code ?? "UNKNOWN_ERROR", payload.message ?? "request failed");
  }
  if (!payload.user) throw new AuthError("UNKNOWN_ERROR", "unexpected response shape");
  return payload.user;
}

export function register(input: { name: string; email: string; password: string }): Promise<AuthUser> {
  return postAuth("/auth/register", input);
}

export function login(input: { email: string; password: string }): Promise<AuthUser> {
  return postAuth("/auth/login", input);
}

export async function logout(): Promise<void> {
  await fetch(`${backendUrl()}/auth/logout`, { method: "POST", credentials: "include" });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch(`${backendUrl()}/auth/me`, { credentials: "include" });
  if (!response.ok) return null;
  const payload = (await response.json()) as { user: AuthUser };
  return payload.user;
}
