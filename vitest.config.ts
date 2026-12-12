import { defineConfig } from "vitest/config";
import path from "path";

const alias = { "@": path.resolve(__dirname, "./src") };

/**
 * Two projects so the ~150 pure unit tests keep running fully in parallel
 * (fast), while the handful of *.integration.test.ts files — which all hit
 * the SAME real Postgres database — never run concurrently with each other.
 *
 * Why this was needed: vitest runs test FILES in parallel by default (one
 * worker per file). The three integration files (src/db/smoke, src/lib/
 * booking/service, src/lib/payments/payments) use disjoint fixture IDs
 * (users/properties), so they don't collide on THOSE — but both
 * service.integration.test.ts and payments.integration.test.ts drive the
 * SAME MockPaymentProvider class independently, and its intent/event ids
 * are deterministic per instance ("mock_int_1", "evt_mock_int_1", …,
 * restarting from 1 for every `new MockPaymentProvider()"). Against a real
 * database, two files racing to be the first to record "evt_mock_int_1" in
 * the shared gateway_webhook_events table (unique on (gateway, event_id))
 * causes whichever file loses the race to hit that table's idempotent-replay
 * path and report someone else's outcome for its own fresh payment —
 * confirmed empirically (both files' inserts land within the same
 * millisecond under `fileParallelism: false` alone, which only throttles
 * *scheduling*, not true mutual exclusion). `pool: "forks"` +
 * `poolOptions.forks.singleFork: true` runs every matched file inside one
 * single forked process/event-loop, which is what actually guarantees no
 * two of these files are ever mid-test at the same time. Unit tests have no
 * such shared external resource, so they're unaffected and stay parallel.
 */
export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.integration.test.ts"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          environment: "node",
          include: ["src/**/*.integration.test.ts"],
          pool: "forks",
          poolOptions: { forks: { singleFork: true } },
        },
      },
    ],
  },
});
