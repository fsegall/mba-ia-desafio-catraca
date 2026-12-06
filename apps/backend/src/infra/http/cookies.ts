export function parseCookie(
  headerValue: string | string[] | undefined,
  name: string,
): string | undefined {
  const raw = Array.isArray(headerValue) ? headerValue.join("; ") : headerValue;
  if (!raw) return undefined;

  for (const pair of raw.split(";")) {
    const separatorIndex = pair.indexOf("=");
    if (separatorIndex === -1) continue;
    const key = pair.slice(0, separatorIndex).trim();
    if (key === name) return decodeURIComponent(pair.slice(separatorIndex + 1).trim());
  }
  return undefined;
}

export function buildSessionCookieHeader(
  cookieName: string,
  token: string,
  maxAgeSeconds: number,
): string {
  const attributes = [
    `${cookieName}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
  ];
  return attributes.join("; ");
}

export function buildClearSessionCookieHeader(cookieName: string): string {
  return `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}
