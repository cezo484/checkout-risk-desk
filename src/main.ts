import { createDesk } from "./desk.js";
import { syntheticOrders } from "./orders.js";

const desk = createDesk();
const orders = syntheticOrders(60);

console.log(`Checkout Risk Desk: streaming ${orders.length} synthetic Black Friday orders`);
for (const order of orders) desk.submitOrder(order);

await desk.waitForLedger(orders.length);

for (const entry of desk.state.ledger.slice(0, 10)) {
  console.log(`${entry.orderId}  $${entry.amountUsd}  score=${entry.score}  ${entry.decision}  (${entry.reason})`);
}
console.log("...");
console.log(JSON.stringify(desk.state.summary(), null, 2));
console.log(
  `agents: RiskScorer processed ${desk.state.processedByRiskAgent}, LedgerAgent processed ${desk.state.processedByLedgerAgent}`,
);
