export type GetEventPanelInput = {
  eventId: string;
  organizerId: string;
};

export type GetEventPanelOutput = {
  confirmed: number;
  pending: number;
  checkedIn: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
};
