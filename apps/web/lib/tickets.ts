const DEFAULT_BACKEND_URL = "http://localhost:4000";

function backendUrl(): string {
  return process.env["NEXT_PUBLIC_BACKEND_URL"] ?? DEFAULT_BACKEND_URL;
}

export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

export type MyTicket = {
  id: string;
  code: string;
  status: TicketStatus;
  event: { id: string; name: string; startsAt: string; venue: string };
};

export class TicketApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${backendUrl()}${path}`, { credentials: "include", cache: "no-store", ...init });

  const payload = (await response.json()) as T & { code?: string; message?: string };
  if (!response.ok) {
    throw new TicketApiError(payload.code ?? "UNKNOWN_ERROR", payload.message ?? "request failed");
  }
  return payload;
}

// Ingressos do participante autenticado, comprados pela vitrine (F04) —
// ordenados por data de compra descendente pela própria API (ver spec F05 § 5).
export async function listMyTickets(): Promise<MyTicket[]> {
  const payload = await request<{ tickets: MyTicket[] }>("/tickets/mine");
  return payload.tickets;
}
