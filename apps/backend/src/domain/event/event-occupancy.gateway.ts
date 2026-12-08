export interface EventOccupancyPort {
  getOccupiedSeats(eventId: string): Promise<number>;
}
