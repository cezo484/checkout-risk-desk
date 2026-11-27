export interface Order {
  id: string;
  customerId: string;
  amountUsd: number;
  items: number;
  country: string;
  paymentMethod: "card" | "wallet" | "bnpl";
  accountAgeDays: number;
  previousChargebacks: number;
  velocity1h: number; // orders from this customer in the last hour
  discountPct: number; // Black Friday discount applied
}

export interface RiskAssessment {
  orderId: string;
  score: number; // 0..100, higher is riskier
  signals: string[];
}

export type Decision = "approve" | "review" | "decline";

export interface LedgerEntry {
  orderId: string;
  decision: Decision;
  score: number;
  amountUsd: number;
  reason: string;
  at: string;
}

export function scoreOrder(order: Order): RiskAssessment {
  const signals: string[] = [];
  let score = 0;

  if (order.amountUsd >= 1000) { score += 25; signals.push("high_amount"); }
  else if (order.amountUsd >= 500) { score += 12; signals.push("elevated_amount"); }

  if (order.previousChargebacks > 0) {
    score += 20 + order.previousChargebacks * 10;
    signals.push("chargeback_history");
  }

  if (order.accountAgeDays < 7) { score += 15; signals.push("new_account"); }

  if (order.velocity1h >= 5) { score += 20; signals.push("high_velocity"); }
  else if (order.velocity1h >= 3) { score += 10; signals.push("elevated_velocity"); }

  if (order.paymentMethod === "bnpl") { score += 8; signals.push("bnpl"); }

  if (order.discountPct >= 70 && order.amountUsd >= 300) {
    score += 10; signals.push("deep_discount_high_value");
  }

  if (order.items >= 20) { score += 8; signals.push("bulk_items"); }

  return { orderId: order.id, score: Math.min(100, score), signals };
}

export function decide(assessment: RiskAssessment): { decision: Decision; reason: string } {
  if (assessment.score >= 60) {
    return { decision: "decline", reason: `score ${assessment.score}: ${assessment.signals.join(", ")}` };
  }
  if (assessment.score >= 30) {
    return { decision: "review", reason: `score ${assessment.score}: ${assessment.signals.join(", ")}` };
  }
  return { decision: "approve", reason: assessment.signals.length ? `score ${assessment.score}: ${assessment.signals.join(", ")}` : `score ${assessment.score}: no signals` };
}
