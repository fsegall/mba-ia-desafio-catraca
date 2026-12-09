export type PartnerEventSummary = {
  id: string;
  name: string;
  startsAt: Date;
  priceCents: number;
  availableSeats: number;
};

export type GetSellableEventsForPartnerOutput = {
  events: PartnerEventSummary[];
};
