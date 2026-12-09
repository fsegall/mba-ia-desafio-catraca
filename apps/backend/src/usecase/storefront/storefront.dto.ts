export type StorefrontInput = Record<string, never>;

export type StorefrontEventSummary = {
  id: string;
  name: string;
  startsAt: Date;
  venue: string;
  priceCents: number;
  availableSeats: number;
};

export type StorefrontOutput = {
  events: StorefrontEventSummary[];
};
