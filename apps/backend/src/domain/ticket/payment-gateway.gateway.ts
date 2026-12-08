export type GatewayOutcome = "confirmed" | "declined";

export interface PaymentGateway {
  /**
   * Decide o desfecho pelos dígitos do cartão e agenda o callback
   * assincronamente (fire-and-forget); não bloqueia quem chamou.
   */
  scheduleResolution(cardNumber: string, onResolved: (outcome: GatewayOutcome) => void): void;
}
