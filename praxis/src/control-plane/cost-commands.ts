import { PostgresCostLedger } from "../cost-ledger/postgres-cost-ledger";
import type { CostStatus, CostSummary, UsageEventView } from "../cost-ledger/types";
import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import {
  PostgresRunStore,
  type RunDetailView,
} from "../execution-orchestration/run/postgres-run-store";
import { withDatabase } from "./database";
import { type ControlPlaneResult, fail, ok } from "./result";

export interface CostReportData {
  readonly run_id: string;
  readonly cost_status: CostStatus;
  readonly price_snapshot: {
    readonly price_snapshot_id: string;
    readonly version: string;
    readonly content_hash: string;
  };
  readonly cost: CostSummary;
  readonly attempts: readonly {
    readonly attempt_id: string;
    readonly cost_status: CostStatus;
    readonly cost: CostSummary;
  }[];
  readonly usage_events: readonly UsageEventView[];
}

export function buildCostReport(detail: RunDetailView): CostReportData {
  return {
    run_id: detail.run.run_id,
    cost_status: detail.run.cost_status,
    price_snapshot: detail.run.price_snapshot,
    cost: detail.run.cost,
    attempts: detail.attempts.map((attempt) => ({
      attempt_id: attempt.attempt_id,
      cost_status: attempt.cost_status,
      cost: attempt.cost,
    })),
    usage_events: detail.attempts.flatMap((attempt) => attempt.usage_events),
  };
}

export async function showRunCost(
  runId: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<CostReportData>> {
  return withDatabase("cost.show", databaseUrlFlag, async (sql) => {
    const detail = await new PostgresRunStore(sql).findByRunId(runId);
    if (detail === undefined) {
      return fail("cost.show", [`no run ${runId}`], {
        code: "NOT_FOUND",
        message: `run ${runId} does not exist`,
      });
    }
    const report = buildCostReport(detail);
    return ok("cost.show", describeCostReport(report, "cost"), report);
  });
}

export async function recomputeRunCost(
  runId: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<CostReportData>> {
  return withDatabase("cost.recompute", databaseUrlFlag, async (sql) => {
    const runStore = new PostgresRunStore(sql);
    const detail = await runStore.findByRunId(runId);
    if (detail === undefined) {
      return fail("cost.recompute", [`no run ${runId}`], {
        code: "NOT_FOUND",
        message: `run ${runId} does not exist`,
      });
    }
    const registered = await new PostgresManifestRegistry(sql).find(
      detail.run.manifest.manifest_id,
      detail.run.manifest.manifest_version,
    );
    if (registered === undefined) {
      return fail("cost.recompute", [`no registered manifest for run ${runId}`], {
        code: "NOT_FOUND",
        message: `evaluation manifest ${detail.run.manifest.manifest_id} ${detail.run.manifest.manifest_version} is not registered`,
      });
    }
    const priceSnapshot = registered.document.price_snapshot;
    if (priceSnapshot.content_hash !== detail.run.price_snapshot.content_hash) {
      return fail(
        "cost.recompute",
        [
          `frozen price snapshot ${priceSnapshot.content_hash} differs from run snapshot ${detail.run.price_snapshot.content_hash}`,
        ],
        {
          code: "PRICE_SNAPSHOT_MISMATCH",
          message: "recompute requires the exact price snapshot frozen into the run",
        },
      );
    }

    const recomputed = await new PostgresCostLedger(sql).recompute(runId, priceSnapshot);
    const report: CostReportData = {
      run_id: runId,
      cost_status: recomputed.cost_status,
      price_snapshot: detail.run.price_snapshot,
      cost: recomputed.cost,
      attempts: recomputed.attempts,
      usage_events: recomputed.usage_events,
    };
    return ok(
      "cost.recompute",
      describeCostReport(report, "recomputed from raw usage events and frozen price snapshot"),
      report,
    );
  });
}

export function costStatusLabel(status: CostStatus): string {
  switch (status) {
    case "measured":
      return "measured (实测用量计价)";
    case "estimated":
      return "estimated (估算)";
    case "missing":
      return "missing (缺失)";
    case "pending_aggregation":
      return "pending_aggregation (待归集)";
  }
}

export function describeCostReport(report: CostReportData, prefix: string): readonly string[] {
  const standardized =
    report.cost.standardized_cost_usd === null
      ? "null (缺失不按零处理)"
      : `${report.cost.standardized_cost_usd} ${report.cost.currency}`;
  return [
    `run ${report.run_id} cost (${prefix}): ${costStatusLabel(report.cost_status)}`,
    `  standardized cost ${standardized} · priced subtotal ${report.cost.priced_subtotal_usd} ${report.cost.currency} · price snapshot ${report.price_snapshot.price_snapshot_id} ${report.price_snapshot.version} (${report.price_snapshot.content_hash})`,
    `  usage events ${report.cost.usage_event_count} (model=${report.cost.model_call_count} tool=${report.cost.tool_call_count}; measured=${report.cost.measured_count} estimated=${report.cost.estimated_count} missing=${report.cost.missing_count})`,
    ...report.attempts.map(
      (attempt) =>
        `  attempt ${attempt.attempt_id} ${costStatusLabel(attempt.cost_status)} · standardized cost ${
          attempt.cost.standardized_cost_usd === null
            ? "null"
            : `${attempt.cost.standardized_cost_usd} ${attempt.cost.currency}`
        }`,
    ),
  ];
}
