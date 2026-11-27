import type { Order } from "./risk.js";

// Deterministic synthetic Black Friday order stream. No real customer data.
export function syntheticOrders(count: number, seed = 42): Order[] {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const countries = ["US", "DE", "TR", "GB", "FR", "NL"];
  const methods: Order["paymentMethod"][] = ["card", "wallet", "bnpl"];
  const orders: Order[] = [];
  for (let i = 0; i < count; i++) {
    orders.push({
      id: `ord-${1000 + i}`,
      customerId: `cust-${Math.floor(rand() * 40)}`,
      amountUsd: Math.round(20 + rand() * 1480),
      items: 1 + Math.floor(rand() * 24),
      country: countries[Math.floor(rand() * countries.length)],
      paymentMethod: methods[Math.floor(rand() * methods.length)],
      accountAgeDays: Math.floor(rand() * 900),
      previousChargebacks: rand() < 0.12 ? 1 + Math.floor(rand() * 3) : 0,
      velocity1h: Math.floor(rand() * 8),
      discountPct: Math.floor(rand() * 85),
    });
  }
  return orders;
}
