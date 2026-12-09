export type StorefrontDetailInput = {
  eventId: string;
};

export type StorefrontEventDetail = {
  id: string;
  name: string;
  startsAt: Date;
  venue: string;
  priceCents: number;
  availableSeats: number;
};

export type StorefrontDetailOutput = {
  event: StorefrontEventDetail;
};
