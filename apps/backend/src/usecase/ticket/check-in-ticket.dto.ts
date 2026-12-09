export type CheckInResult = "invalid" | "event_cancelled" | "not_confirmed" | "already_used" | "checked_in";

export type CheckInTicketInput = {
  eventId: string;
  organizerId: string;
  code: string;
};

export type CheckInTicketOutput = {
  result: CheckInResult;
};
