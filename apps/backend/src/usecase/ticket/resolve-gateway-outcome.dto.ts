import type { GatewayOutcome } from "@/domain/ticket/payment-gateway.gateway";

export type ResolveGatewayOutcomeInput = {
  ticketId: string;
  outcome: GatewayOutcome;
};

export type ResolveGatewayOutcomeOutput = {
  applied: boolean;
};
