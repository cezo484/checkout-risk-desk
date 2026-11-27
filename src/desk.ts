import {
  defineRuntime,
  RuntimeState,
  createAgent,
  createHuman,
  SituationSpecification,
  type SituationHandler,
  type SituationContext,
} from "@mozaik-ai/core";
import { scoreOrder, decide, type Order, type LedgerEntry } from "./risk.js";

export class DeskState {
  assessments = new Map<string, number>();
  ledger: LedgerEntry[] = [];
  inFlight = 0;
  maxConcurrent = 0;
  processedByRiskAgent = 0;
  processedByLedgerAgent = 0;

  enter() {
    this.inFlight += 1;
    this.maxConcurrent = Math.max(this.maxConcurrent, this.inFlight);
  }
  leave() {
    this.inFlight -= 1;
  }
  summary() {
    const counts = { approve: 0, review: 0, decline: 0 };
    let approvedUsd = 0;
    for (const e of this.ledger) {
      counts[e.decision] += 1;
      if (e.decision === "approve") approvedUsd += e.amountUsd;
    }
    return { counts, approvedUsd, total: this.ledger.length, maxConcurrent: this.maxConcurrent };
  }
}

class AppState extends RuntimeState {
  desk = new DeskState();
}

const { initializeRuntime, join, sendMessage } = defineRuntime<AppState>();

class WhenFeedSendsOrder extends SituationSpecification {
  isSatisfiedBy({ event }: SituationContext): boolean {
    return (
      event.type === "message.sent" &&
      typeof (event.payload as { message?: unknown }).message === "string" &&
      ((event.payload as { message: string }).message.startsWith("order:"))
    );
  }
}

class WhenRiskIsScored extends SituationSpecification {
  isSatisfiedBy({ event }: SituationContext): boolean {
    return (
      event.type === "message.sent" &&
      typeof (event.payload as { message?: unknown }).message === "string" &&
      ((event.payload as { message: string }).message.startsWith("risk:"))
    );
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Desk {
  state: DeskState;
  feedId: string;
  submitOrder(order: Order): void;
  waitForLedger(expected: number, timeoutMs?: number): Promise<void>;
}

export function createDesk(): Desk {
  const appState = new AppState();
  const desk = appState.desk;
  initializeRuntime({ state: appState });

  // Agent 1: scores checkout risk for every incoming order.
  const riskHandler: SituationHandler = {
    specification: new WhenFeedSendsOrder(),
    processor: {
      async apply({ event }) {
        const { message } = event.payload as { message: string };
        const order = JSON.parse(message.slice("order:".length)) as Order;
        desk.enter();
        try {
          await sleep(5 + (order.amountUsd % 7)); // simulated scoring latency
          const assessment = scoreOrder(order);
          desk.assessments.set(order.id, assessment.score);
          desk.processedByRiskAgent += 1;
          sendMessage(`risk:${JSON.stringify({ order, assessment })}`, riskAgent.getId());
        } finally {
          desk.leave();
        }
      },
    },
  };

  // Agent 2: turns risk scores into ledger decisions.
  const ledgerHandler: SituationHandler = {
    specification: new WhenRiskIsScored(),
    processor: {
      async apply({ event }) {
        const { message } = event.payload as { message: string };
        const { order, assessment } = JSON.parse(message.slice("risk:".length)) as {
          order: Order;
          assessment: ReturnType<typeof scoreOrder>;
        };
        desk.enter();
        try {
          await sleep(3 + (order.items % 5)); // simulated ledger write latency
          const { decision, reason } = decide(assessment);
          desk.ledger.push({
            orderId: order.id,
            decision,
            score: assessment.score,
            amountUsd: order.amountUsd,
            reason,
            at: new Date().toISOString(),
          });
          desk.processedByLedgerAgent += 1;
        } finally {
          desk.leave();
        }
      },
    },
  };

  const riskAgent = createAgent({
    name: "RiskScorer",
    capabilities: ["risk-scoring"],
    instruction: "Score synthetic Black Friday checkout orders for fraud risk and publish the score.",
    tools: [],
    handlers: [riskHandler],
  });

  const ledgerAgent = createAgent({
    name: "LedgerAgent",
    capabilities: ["ledger"],
    instruction: "Turn risk scores into approve, review, or decline ledger entries.",
    tools: [],
    handlers: [ledgerHandler],
  });

  const feed = createHuman({ name: "OrderFeed", capabilities: [], handlers: [] });

  join(feed);
  join(riskAgent);
  join(ledgerAgent);

  return {
    state: desk,
    feedId: feed.getId(),
    submitOrder(order: Order) {
      sendMessage(`order:${JSON.stringify(order)}`, feed.getId());
    },
    async waitForLedger(expected: number, timeoutMs = 15000) {
      const start = Date.now();
      while (desk.ledger.length < expected) {
        if (Date.now() - start > timeoutMs) {
          throw new Error(`ledger timeout: ${desk.ledger.length}/${expected}`);
        }
        await sleep(10);
      }
    },
  };
}
