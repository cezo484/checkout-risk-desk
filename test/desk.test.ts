import { describe, it, expect } from "vitest";
import { scoreOrder, decide, type Order } from "../src/risk.js";
import { syntheticOrders } from "../src/orders.js";
import { createDesk } from "../src/desk.js";

const base: Order = {
  id: "ord-test",
  customerId: "cust-1",
  amountUsd: 120,
  items: 2,
  country: "US",
  paymentMethod: "card",
  accountAgeDays: 400,
  previousChargebacks: 0,
  velocity1h: 1,
  discountPct: 30,
};

describe("risk scoring", () => {
  it("approves a clean order", () => {
    const a = scoreOrder(base);
    expect(a.score).toBeLessThan(30);
    expect(decide(a).decision).toBe("approve");
  });

  it("declines chargeback history with high velocity", () => {
    const a = scoreOrder({ ...base, previousChargebacks: 2, velocity1h: 6, amountUsd: 1200 });
    expect(a.score).toBeGreaterThanOrEqual(60);
    expect(decide(a).decision).toBe("decline");
  });

  it("sends borderline orders to review", () => {
    const a = scoreOrder({ ...base, accountAgeDays: 2, amountUsd: 600, paymentMethod: "bnpl" });
    expect(decide(a).decision).toBe("review");
  });
});

describe("concurrent desk", () => {
  it("processes the full synthetic stream with both agents concurrently", async () => {
    const desk = createDesk();
    const orders = syntheticOrders(40, 7);
    for (const order of orders) desk.submitOrder(order);
    await desk.waitForLedger(orders.length);

    expect(desk.state.ledger).toHaveLength(orders.length);
    expect(desk.state.processedByRiskAgent).toBe(orders.length);
    expect(desk.state.processedByLedgerAgent).toBe(orders.length);
    // Orders are submitted without waiting, so handlers overlap in time.
    expect(desk.state.maxConcurrent).toBeGreaterThan(1);

    const ids = new Set(desk.state.ledger.map((e) => e.orderId));
    expect(ids.size).toBe(orders.length);
    const summary = desk.state.summary();
    expect(summary.counts.approve + summary.counts.review + summary.counts.decline).toBe(orders.length);
  });
});
