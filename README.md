# Checkout Risk Desk

Two concurrent Mozaik agents that guard a synthetic Black Friday checkout stream: one scores fraud risk, the other writes the decision ledger. Built for the Black Friday AI Hackathon (JigJoy) on `@mozaik-ai/core`. All data is synthetic; no real customers, cards, or payments are involved.

## What it does

Black Friday traffic spikes are exactly when fraud checks get rushed. Checkout Risk Desk splits the work between two reactive agents that run at the same time on a shared Mozaik runtime state:

- **RiskScorer** reacts to every incoming order, computes a 0-100 risk score from amount, chargeback history, account age, order velocity, payment method, discount depth, and basket size, then publishes the assessment.
- **LedgerAgent** reacts to each published score and writes an `approve`, `review`, or `decline` entry to the shared ledger with the reason.

The order feed publishes orders without waiting for earlier ones to finish, so scoring and ledger writes overlap in time. The desk tracks how many handlers are in flight at once (`maxConcurrent`), and the test suite asserts that overlap is real, not sequential.

## Architecture

```text
OrderFeed (human participant)
  -> "order:{...}" message
RiskScorer agent  -- scoreOrder() --> shared DeskState.assessments
  -> "risk:{...}" message
LedgerAgent agent -- decide() -----> shared DeskState.ledger
```

- `src/risk.ts` - pure scoring and decision logic.
- `src/orders.ts` - deterministic synthetic Black Friday order generator.
- `src/desk.ts` - Mozaik runtime: `RuntimeState` subclass holding the shared `DeskState`, two `createAgent` participants with `SituationSpecification` handlers, one `createHuman` order feed.
- `src/main.ts` - streams 60 synthetic orders and prints the ledger summary.
- `test/desk.test.ts` - scoring unit tests plus an end-to-end concurrency test.

## How concurrency works

Mozaik participants react to events in a shared runtime instead of being called in sequence. The feed emits all orders back to back. Each `order:` event triggers RiskScorer's handler, which awaits a simulated scoring latency before publishing a `risk:` event; each `risk:` event triggers LedgerAgent's handler, which awaits a simulated ledger-write latency. Because handlers are async and events keep arriving, multiple scorings and ledger writes are in flight simultaneously against the same shared state. `DeskState.maxConcurrent` records the peak overlap, and the demo prints it.

## Run

```bash
npm install
npm start   # stream 60 synthetic orders, print ledger summary
npm test    # scoring tests + concurrency test
npm run build
```

## Example output

```text
Checkout Risk Desk: streaming 60 synthetic Black Friday orders
ord-1000  $...  score=...  approve  (...)
...
{ "counts": { "approve": ..., "review": ..., "decline": ... }, "approvedUsd": ..., "total": 60, "maxConcurrent": ... }
```

## Notes

- Finance theme, synthetic data only. Scores are a transparent rule set, not a trained model, so every decision carries its signals as the reason.
- No provider API key is needed: the agents react with deterministic handlers instead of model inference.
