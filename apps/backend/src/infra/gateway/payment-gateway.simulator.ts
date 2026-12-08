import type { GatewayOutcome, PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";

type OutcomeRule = { outcome: GatewayOutcome; delayRangeMs: [number, number] };

// Tabela fixa do brief: desfecho e janela de resposta pelo final do cartão.
const RULE_BY_LAST_4_DIGITS: Record<string, OutcomeRule> = {
  "0001": { outcome: "confirmed", delayRangeMs: [2000, 5000] },
  "0002": { outcome: "declined", delayRangeMs: [2000, 5000] },
  "0003": { outcome: "confirmed", delayRangeMs: [30_000, 40_000] },
  "0004": { outcome: "declined", delayRangeMs: [30_000, 40_000] },
};
const DEFAULT_RULE: OutcomeRule = { outcome: "declined", delayRangeMs: [2000, 5000] };

export class PaymentGatewaySimulator implements PaymentGateway {
  constructor(private readonly fastModeDivisor?: number) {}

  scheduleResolution(cardNumber: string, onResolved: (outcome: GatewayOutcome) => void): void {
    const rule = RULE_BY_LAST_4_DIGITS[cardNumber.slice(-4)] ?? DEFAULT_RULE;
    const [minMs, maxMs] = rule.delayRangeMs;
    const rawDelayMs = minMs + Math.random() * (maxMs - minMs);
    const delayMs = this.fastModeDivisor ? rawDelayMs / this.fastModeDivisor : rawDelayMs;

    setTimeout(() => onResolved(rule.outcome), delayMs);
  }
}
