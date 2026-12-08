import { describe, expect, it, vi } from "vitest";
import { PaymentGatewaySimulator } from "./payment-gateway.simulator";

describe("PaymentGatewaySimulator", () => {
  it.each([
    ["4000000000000001", "confirmed", 2000, 5000],
    ["4000000000000002", "declined", 2000, 5000],
    ["4000000000000003", "confirmed", 30_000, 40_000],
    ["4000000000000004", "declined", 30_000, 40_000],
    ["4000000000009999", "declined", 2000, 5000],
  ] as const)("maps card ending %s to %s within [%i, %i]ms", (cardNumber, expectedOutcome, minMs, maxMs) => {
    vi.useFakeTimers();
    const gateway = new PaymentGatewaySimulator();
    const onResolved = vi.fn();

    gateway.scheduleResolution(cardNumber, onResolved);

    vi.advanceTimersByTime(minMs - 1);
    expect(onResolved).not.toHaveBeenCalled();

    vi.advanceTimersByTime(maxMs - minMs + 1);
    expect(onResolved).toHaveBeenCalledTimes(1);
    expect(onResolved).toHaveBeenCalledWith(expectedOutcome);

    vi.useRealTimers();
  });

  it("compresses the delay proportionally when a fast-mode divisor is set", () => {
    vi.useFakeTimers();
    const gateway = new PaymentGatewaySimulator(1000);
    const onResolved = vi.fn();

    gateway.scheduleResolution("4000000000000001", onResolved);

    vi.advanceTimersByTime(5);
    expect(onResolved).toHaveBeenCalledWith("confirmed");

    vi.useRealTimers();
  });
});
