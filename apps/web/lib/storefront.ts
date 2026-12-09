const DEFAULT_BACKEND_URL = "http://localhost:4000";

function backendUrl(): string {
  return process.env["NEXT_PUBLIC_BACKEND_URL"] ?? DEFAULT_BACKEND_URL;
}

export type StorefrontEventSummary = {
  id: string;
  name: string;
  startsAt: string;
  venue: string;
  priceCents: number;
  availableSeats: number;
};

export type StorefrontEventDetail = StorefrontEventSummary;

export class StorefrontApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${backendUrl()}${path}`, { cache: "no-store", ...init });

  const payload = (await response.json()) as T & { code?: string; message?: string };
  if (!response.ok) {
    throw new StorefrontApiError(payload.code ?? "UNKNOWN_ERROR", payload.message ?? "request failed");
  }
  return payload;
}

export async function listStorefrontEvents(): Promise<StorefrontEventSummary[]> {
  const payload = await request<{ events: StorefrontEventSummary[] }>("/public/events");
  return payload.events;
}

export async function getStorefrontEvent(id: string): Promise<StorefrontEventDetail> {
  const payload = await request<{ event: StorefrontEventDetail }>(`/public/events/${id}`);
  return payload.event;
}

export type PurchaseTicketOutput = {
  id: string;
  code: string;
  status: string;
};

// Compra a partir da vitrine (participante autenticado) — ação de F04 exposta
// aqui porque é na página de detalhe de F03 que ela vive (ver PRD F03 §
// "Página de detalhe do evento com os mesmos dados + ação de compra (F04)").
export async function purchaseTicket(eventId: string, cardNumber: string): Promise<PurchaseTicketOutput> {
  const payload = await request<{ ticket: PurchaseTicketOutput }>(`/events/${eventId}/purchases`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ cardNumber }),
  });
  return payload.ticket;
}
