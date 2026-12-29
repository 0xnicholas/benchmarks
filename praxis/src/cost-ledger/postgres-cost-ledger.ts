import { createHash } from "node:crypto";
import type { JSONValue, Sql, TransactionSql } from "postgres";
import type { PriceSnapshot } from "../evaluation-definition/manifest/types";
import { PostgresRunStore } from "../execution-orchestration/run/postgres-run-store";
import {
  deriveUsageSource,
  emptyCostSummary,
  missingCostSummary,
  priceModelUsage,
  priceToolUsage,
  summarizeUsageCosts,
  type CallPricing,
  type SummarizableUsageEvent,
} from "./pricing";
import type { CostStatus, CostSummary, UsageEventView } from "./types";

export interface CostUsageEventRow {
  readonly usage_event_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly call_kind: "model" | "tool";
  readonly model_call_id: string | null;
  readonly tool_call_id: string | null;
  readonly call_sequence: number;
  readonly candidate_id: string;
  readonly model_id: string | null;
  readonly tool_name: string | null;
  readonly tool_version: string | null;
  readonly call_status: string;
  readonly occurred_at: Date | string;
  readonly provider_request_id: string | null;
  readonly price_snapshot_id: string;
  readonly price_snapshot_version: string;
  readonly price_snapshot_hash: string;
  readonly raw_usage: Record<string, unknown> | null;
  readonly usage_source: "provider" | "estimated" | "missing";
  readonly cost_status: "measured" | "estimated" | "missing";
  readonly input_tokens: number | null;
  readonly output_tokens: number | null;
  readonly standardized_cost_usd: number | null;
  readonly price_source: UsageEventView["price_source"];
  readonly error: string | null;
}

interface TaskRunCostRow {
  readonly cost_status: CostStatus;
  readonly cost_summary: CostSummary | null;
  readonly cost_collection_fault: string | null;
  readonly execution_status: string;
}

export class PostgresCostLedger {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async listUsageEvents(runId: string): Promise<UsageEventView[]> {
    const rows = await this.#sql<CostUsageEventRow[]>`
      SELECT * FROM cost_usage_events WHERE run_id = ${runId}
      ORDER BY occurred_at, call_sequence, usage_event_id`;
    return rows.map(toUsageEventView);
  }

  async recordModelUsage(input: {
    readonly run_id: string;
    readonly attempt_id: string;
    readonly model_call_id: string;
    readonly turn_number: number;
    readonly candidate_id: string;
    readonly model_id: string;
    readonly call_status: string;
    readonly provider_request_id: string | null;
    readonly raw_usage: unknown;
    readonly occurred_at: string;
    readonly price_snapshot: PriceSnapshot;
  }): Promise<void> {
    const pricing = priceModelUsage({
      rawUsage: input.raw_usage,
      modelId: input.model_id,
      candidateId: input.candidate_id,
      priceSnapshot: input.price_snapshot,
    });
    const usageEventId = derivedUsageEventId(input.model_call_id);
    const rawUsageJson = toRawUsageJson(input.raw_usage);
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${input.run_id} FOR UPDATE`;
      const inserted = await tx<{ usage_event_id: string }[]>`
        INSERT INTO cost_usage_events (
          usage_event_id, run_id, attempt_id, call_kind, model_call_id, tool_call_id, tool_sequence,
          call_sequence, candidate_id, model_id, tool_name, tool_version, call_status,
          occurred_at, provider_request_id, price_snapshot_id, price_snapshot_version,
          price_snapshot_hash, raw_usage, usage_source, cost_status, input_tokens,
          output_tokens, standardized_cost_usd, price_source, error
        ) VALUES (
          ${usageEventId}, ${input.run_id}, ${input.attempt_id}, 'model', ${input.model_call_id}, ${null}, ${null},
          ${input.turn_number}, ${input.candidate_id}, ${input.model_id}, ${null}, ${null}, ${input.call_status},
          ${input.occurred_at}, ${input.provider_request_id}, ${input.price_snapshot.price_snapshot_id},
          ${input.price_snapshot.version}, ${input.price_snapshot.content_hash},
          ${rawUsageJson === null ? null : tx.json(rawUsageJson as JSONValue)},
          ${deriveUsageSource(input.raw_usage)}, ${pricing.cost_status}, ${pricing.input_tokens},
          ${pricing.output_tokens}, ${pricing.standardized_cost_usd},
          ${tx.json(pricing.price_source as unknown as JSONValue)}, ${pricing.error}
        )
        ON CONFLICT (usage_event_id) DO NOTHING
        RETURNING usage_event_id`;
      if (inserted.length > 0) {
        await new PostgresRunStore(this.#sql).appendRunEvent(tx, {
          run_id: input.run_id,
          attempt_id: input.attempt_id,
          event_type: "cost.usage.recorded",
          occurred_at: input.occurred_at,
          data: {
            usage_event_id: usageEventId,
            call_kind: "model",
            model_call_id: input.model_call_id,
            cost_status: pricing.cost_status,
            standardized_cost_usd: pricing.standardized_cost_usd,
            provider_request_id: input.provider_request_id,
            price_snapshot_hash: input.price_snapshot.content_hash,
          },
        });
      }
      await refreshSummariesTx(tx, input.run_id, input.price_snapshot.currency);
    });
  }

  async recordToolUsage(input: {
    readonly run_id: string;
    readonly attempt_id: string;
    readonly tool_call_id: string;
    readonly tool_sequence: number;
    readonly candidate_id: string;
    readonly tool_name: string;
    readonly tool_version: string;
    readonly call_status: string;
    readonly raw_usage: unknown;
    readonly occurred_at: string;
    readonly price_snapshot: PriceSnapshot;
  }): Promise<void> {
    const pricing = priceToolUsage({
      rawUsage: input.raw_usage,
      toolName: input.tool_name,
      toolVersion: input.tool_version,
      callStatus: input.call_status,
      priceSnapshot: input.price_snapshot,
    });
    const usageEventId = derivedUsageEventId(`${input.attempt_id}:tool:${input.tool_sequence}`);
    const rawUsageJson = toRawUsageJson(input.raw_usage);
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${input.run_id} FOR UPDATE`;
      const inserted = await tx<{ usage_event_id: string }[]>`
        INSERT INTO cost_usage_events (
          usage_event_id, run_id, attempt_id, call_kind, model_call_id, tool_call_id, tool_sequence,
          call_sequence, candidate_id, model_id, tool_name, tool_version, call_status,
          occurred_at, provider_request_id, price_snapshot_id, price_snapshot_version,
          price_snapshot_hash, raw_usage, usage_source, cost_status, input_tokens,
          output_tokens, standardized_cost_usd, price_source, error
        ) VALUES (
          ${usageEventId}, ${input.run_id}, ${input.attempt_id}, 'tool', ${null}, ${input.tool_call_id}, ${input.tool_sequence},
          ${input.tool_sequence}, ${input.candidate_id}, ${null}, ${input.tool_name}, ${input.tool_version}, ${input.call_status},
          ${input.occurred_at}, ${null}, ${input.price_snapshot.price_snapshot_id},
          ${input.price_snapshot.version}, ${input.price_snapshot.content_hash},
          ${rawUsageJson === null ? null : tx.json(rawUsageJson as JSONValue)},
          'provider', ${pricing.cost_status}, ${pricing.input_tokens},
          ${pricing.output_tokens}, ${pricing.standardized_cost_usd},
          ${tx.json(pricing.price_source as unknown as JSONValue)}, ${pricing.error}
        )
        ON CONFLICT (usage_event_id) DO NOTHING
        RETURNING usage_event_id`;
      if (inserted.length > 0) {
        await new PostgresRunStore(this.#sql).appendRunEvent(tx, {
          run_id: input.run_id,
          attempt_id: input.attempt_id,
          event_type: "cost.usage.recorded",
          occurred_at: input.occurred_at,
          data: {
            usage_event_id: usageEventId,
            call_kind: "tool",
            tool_call_id: input.tool_call_id,
            cost_status: pricing.cost_status,
            standardized_cost_usd: pricing.standardized_cost_usd,
            price_snapshot_hash: input.price_snapshot.content_hash,
          },
        });
      }
      await refreshSummariesTx(tx, input.run_id, input.price_snapshot.currency);
    });
  }

  async refreshSummaries(runId: string, currency: string): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${runId} FOR UPDATE`;
      await refreshSummariesTx(tx, runId, currency);
    });
  }

  async markCollectionFailure(input: {
    readonly run_id: string;
    readonly attempt_id: string;
    readonly occurred_at: string;
    readonly currency: string;
    readonly message: string;
  }): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${input.run_id} FOR UPDATE`;
      const [runRow] = await tx<{ cost_summary: CostSummary | null }[]>`
        SELECT cost_summary FROM task_runs WHERE run_id = ${input.run_id}`;
      const [attemptRow] = await tx<{ cost_summary: CostSummary | null }[]>`
        SELECT cost_summary FROM attempts WHERE attempt_id = ${input.attempt_id}`;
      const fallback = emptyCostSummary(input.currency);
      const runSummary = missingCostSummary(runRow?.cost_summary ?? fallback);
      const attemptSummary = missingCostSummary(attemptRow?.cost_summary ?? fallback);
      await tx`
        UPDATE task_runs
        SET cost_status = 'missing', cost_collection_fault = ${input.message},
            cost_summary = ${tx.json(runSummary as unknown as JSONValue)}
        WHERE run_id = ${input.run_id}`;
      await tx`
        UPDATE attempts
        SET cost_status = 'missing', cost_summary = ${tx.json(attemptSummary as unknown as JSONValue)}
        WHERE attempt_id = ${input.attempt_id}`;
      await new PostgresRunStore(this.#sql).appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: "cost.unavailable",
        occurred_at: input.occurred_at,
        data: { attempt_id: input.attempt_id, reason: input.message, cost_status: "missing" },
      });
    });
  }

  async recompute(runId: string, priceSnapshot: PriceSnapshot): Promise<void> {
    return this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${runId} FOR UPDATE`;
      const rows = await tx<CostUsageEventRow[]>`
        SELECT * FROM cost_usage_events WHERE run_id = ${runId}
        ORDER BY occurred_at, call_sequence, usage_event_id`;
      const recomputed = rows.map((row) => {
        const pricing =
          row.call_kind === "model"
            ? priceModelUsage({
                rawUsage: row.raw_usage,
                modelId: row.model_id ?? "",
                candidateId: row.candidate_id,
                priceSnapshot,
              })
            : priceToolUsage({
                rawUsage: row.raw_usage,
                toolName: row.tool_name ?? "",
                toolVersion: row.tool_version ?? "",
                callStatus: row.call_status,
                priceSnapshot,
              });
        return applyRecomputedPricing(row, pricing);
      });
      const [runRow] = await tx<
        { execution_status: string; cost_collection_fault: string | null }[]
      >`SELECT execution_status, cost_collection_fault FROM task_runs WHERE run_id = ${runId}`;
      const terminal = runRow !== undefined && runRow.execution_status !== "running";
      let summary = summarizeUsageCosts(recomputed, {
        terminal,
        currency: priceSnapshot.currency,
      });
      if (runRow?.cost_collection_fault != null) {
        summary = missingCostSummary(summary);
      }

      const attemptIds = [
        ...new Set(recomputed.map((event) => event.attempt_id)),
        ...(
          await tx<
            { attempt_id: string }[]
          >`SELECT attempt_id FROM attempts WHERE run_id = ${runId}`
        ).map((row) => row.attempt_id),
      ];
      for (const attemptId of new Set(attemptIds)) {
        const attemptSummary = summarizeUsageCosts(
          recomputed.filter((event) => event.attempt_id === attemptId),
          { terminal, currency: priceSnapshot.currency },
        );
        await tx`
          UPDATE attempts
          SET cost_status = ${attemptSummary.status}, cost_summary = ${tx.json(attemptSummary as unknown as JSONValue)}
          WHERE run_id = ${runId} AND attempt_id = ${attemptId}`;
      }
      await tx`
        UPDATE task_runs
        SET cost_status = ${summary.status}, cost_summary = ${tx.json(summary as unknown as JSONValue)}
        WHERE run_id = ${runId}`;
    });
  }
}

export function toUsageEventView(row: CostUsageEventRow): UsageEventView {
  return {
    schema_version: 1,
    usage_event_id: row.usage_event_id,
    run_id: row.run_id,
    attempt_id: row.attempt_id,
    call_kind: row.call_kind,
    model_call_id: row.model_call_id,
    tool_call_id: row.tool_call_id,
    call_sequence: row.call_sequence,
    model_id: row.model_id,
    tool_name: row.tool_name,
    tool_version: row.tool_version,
    call_status: row.call_status,
    occurred_at: toIso(row.occurred_at),
    provider_request_id: row.provider_request_id,
    price_snapshot: {
      price_snapshot_id: row.price_snapshot_id,
      version: row.price_snapshot_version,
      content_hash: row.price_snapshot_hash,
    },
    raw_usage: row.raw_usage,
    usage_source: row.usage_source,
    cost_status: row.cost_status,
    input_tokens: row.input_tokens,
    output_tokens: row.output_tokens,
    standardized_cost_usd: row.standardized_cost_usd,
    price_source: row.price_source,
    error: row.error,
  };
}

async function refreshSummariesTx(
  tx: TransactionSql,
  runId: string,
  currency: string,
): Promise<void> {
  const [runRow] = await tx<TaskRunCostRow[]>`
    SELECT cost_status, cost_summary, cost_collection_fault, execution_status
    FROM task_runs WHERE run_id = ${runId}`;
  const terminal = runRow !== undefined && runRow.execution_status !== "running";
  const rows = await tx<CostUsageEventRow[]>`
    SELECT * FROM cost_usage_events WHERE run_id = ${runId} ORDER BY call_sequence, usage_event_id`;
  const events = rows.map(toUsageEventView);

  const attemptIds = [
    ...new Set([
      ...events.map((event) => event.attempt_id),
      ...(
        await tx<{ attempt_id: string }[]>`SELECT attempt_id FROM attempts WHERE run_id = ${runId}`
      ).map((row) => row.attempt_id),
    ]),
  ];
  for (const attemptId of attemptIds) {
    const attemptSummary = summarizeUsageCosts(
      events.filter((event) => event.attempt_id === attemptId),
      { terminal, currency },
    );
    await tx`
      UPDATE attempts
      SET cost_status = ${attemptSummary.status}, cost_summary = ${tx.json(attemptSummary as unknown as JSONValue)}
      WHERE run_id = ${runId} AND attempt_id = ${attemptId}`;
  }

  let runSummary = summarizeUsageCosts(events, { terminal, currency });
  if (runRow?.cost_collection_fault != null) {
    runSummary = missingCostSummary(runSummary);
  }
  await tx`
    UPDATE task_runs
    SET cost_status = ${runSummary.status}, cost_summary = ${tx.json(runSummary as unknown as JSONValue)}
    WHERE run_id = ${runId}`;
}

function applyRecomputedPricing(row: CostUsageEventRow, pricing: CallPricing): UsageEventView {
  return {
    ...toUsageEventView(row),
    cost_status: pricing.cost_status,
    input_tokens: pricing.input_tokens,
    output_tokens: pricing.output_tokens,
    standardized_cost_usd: pricing.standardized_cost_usd,
    price_source: pricing.price_source,
    error: pricing.error,
  };
}

function derivedUsageEventId(seed: string): string {
  return `use_${createHash("sha256").update(seed, "utf8").digest("hex").slice(0, 32)}`;
}

function toRawUsageJson(rawUsage: unknown): Record<string, unknown> | null {
  if (rawUsage === null || rawUsage === undefined || typeof rawUsage !== "object") {
    return null;
  }
  return JSON.parse(JSON.stringify(rawUsage)) as Record<string, unknown>;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export type { SummarizableUsageEvent };
