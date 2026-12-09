const DEFAULT_BACKEND_URL = "http://localhost:4000";

function backendUrl(): string {
  return process.env["NEXT_PUBLIC_BACKEND_URL"] ?? DEFAULT_BACKEND_URL;
}

export type EventStatus = "draft" | "published" | "cancelled";

export type EventSummary = {
  id: string;
  name: string;
  status: EventStatus;
  startsAt: string;
};

export type EventDetail = {
  id: string;
  name: string;
  startsAt: string;
  venue: string;
  capacityTotal: number;
  priceCents: number;
  status: EventStatus;
};

export class EventApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${backendUrl()}${path}`, {
    credentials: "include",
    ...(init?.body !== undefined && { headers: { "content-type": "application/json" } }),
    ...init,
  });

  const payload = (await response.json()) as T & { code?: string; message?: string };
  if (!response.ok) {
    throw new EventApiError(payload.code ?? "UNKNOWN_ERROR", payload.message ?? "request failed");
  }
  return payload;
}

export async function listMyEvents(): Promise<EventSummary[]> {
  const payload = await request<{ events: EventSummary[] }>("/events/mine");
  return payload.events;
}

export async function getEvent(id: string): Promise<EventDetail> {
  const payload = await request<{ event: EventDetail }>(`/events/${id}`);
  return payload.event;
}

export type CreateEventInput = {
  name: string;
  startsAt: string;
  venue: string;
  capacityTotal: number;
  priceCents: number;
};

export async function createEvent(input: CreateEventInput): Promise<EventDetail> {
  const payload = await request<{ event: EventDetail }>("/events", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return payload.event;
}

export type EditEventInput = Partial<CreateEventInput>;

export async function editEvent(id: string, input: EditEventInput): Promise<EventDetail> {
  const payload = await request<{ event: EventDetail }>(`/events/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return payload.event;
}

export async function publishEvent(id: string): Promise<EventDetail> {
  const payload = await request<{ event: EventDetail }>(`/events/${id}/publish`, { method: "POST" });
  return payload.event;
}

export async function cancelEvent(id: string): Promise<EventDetail> {
  const payload = await request<{ event: EventDetail }>(`/events/${id}/cancel`, { method: "POST" });
  return payload.event;
}

export type CheckInResult = "invalid" | "event_cancelled" | "not_confirmed" | "already_used" | "checked_in";

export async function checkInTicket(eventId: string, code: string): Promise<CheckInResult> {
  const payload = await request<{ result: CheckInResult }>(`/events/${eventId}/checkin`, {
    method: "POST",
    body: JSON.stringify({ code }),
  });
  return payload.result;
}

export type EventPanel = {
  confirmed: number;
  pending: number;
  checkedIn: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
};

export function getEventPanel(eventId: string): Promise<EventPanel> {
  return request<EventPanel>(`/events/${eventId}/panel`);
}
