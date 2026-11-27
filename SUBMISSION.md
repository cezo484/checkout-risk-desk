# Black Friday AI Hackathon submission: Checkout Risk Desk

**Project name:** Checkout Risk Desk

**Repository:** https://github.com/cezo484/checkout-risk-desk

**Description:**
Checkout Risk Desk is a finance-themed pair of concurrent Mozaik agents that guard a synthetic Black Friday checkout stream. The RiskScorer agent reacts to every incoming order and computes a transparent 0-100 fraud-risk score from amount, chargeback history, account age, order velocity, payment method, discount depth, and basket size. The LedgerAgent reacts to each published score and writes an approve, review, or decline entry with its reason to a shared ledger. All orders are generated synthetically in code; no real customer or payment data is used. Run `npm start` to stream 60 synthetic orders and see the ledger summary, or `npm test` for the scoring and concurrency tests.

**How the agents run concurrently:**
Both agents are Mozaik participants in one runtime with a shared `RuntimeState`. The order feed publishes orders back to back without waiting. Each `order:` event triggers RiskScorer's situation handler, which scores asynchronously and publishes a `risk:` event; each `risk:` event triggers LedgerAgent's handler, which writes the ledger entry asynchronously. Because handlers await simulated scoring and ledger-write latencies while new events keep arriving, multiple scorings and ledger writes are in flight at the same time against the shared state. The desk records the peak number of simultaneous handlers (`maxConcurrent`), the demo prints it, and the test suite asserts it is greater than 1 while all orders reach the ledger exactly once.
