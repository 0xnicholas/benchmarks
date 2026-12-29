import { createHash } from "node:crypto";
import type { JSONValue, Sql, TransactionSql } from "postgres";
import type { PriceSnapshot } from "../evaluation-definition/manifest/types";
import { appendRunEvent } from "../execution-orchestration/run/postgres-run-store";
import {
  deriveUsageSource,
  emptyCostSummary,
  missingCostSummary,
  priceModelUsage,
  priceToolUsage,
  summarizeUsageCosts,
  type CallPricing,
} from "./pricing";
import type { CostStatus, CostSummary, UsageEventView } from "./types";
import { toUsageEventView, type CostUsageEventRow } from "./usage-event-view";

export interface RecomputedCostReport {
  readonly cost_status: CostStatus;
  readonly cost: CostSummary;
  readonly attempts: readonly {
    readonly attempt_id: string;
    readonly cost_status: CostStatus;
    readonly cost: CostSummary;
  }[];
  readonly usage_events: readonly UsageEventView[];
}

interface PendingUsageEvent {
  readonly usage_event_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly call_kind: "model" | "tool";
  readonly model_call_id: string | null;
  readonly tool_call_id: string | null;
  readonly tool_sequence: number | null;
  readonly call_sequence: number;
  readonly candidate_id: string;
  readonly model_id: string | null;
  readonly tool_name: string | null;
  readonly tool_version: string | null;
  readonly call_status: string;
  readonly occurred_at: string;
  readonly provider_request_id: string | null;
  readonly raw_usage: Record<string, unknown> | null;
  readonly usage_source: "provider" | "estimated" | "missing";
  readonly pricing: CallPricing;
  readonly price_snapshot: PriceSnapshot;
}

export class PostgresCostLedger {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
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
    await this.#insertUsageEvent({
      usage_event_id: derivedUsageEventId(input.model_call_id),
      run_id: input.run_id,
      attempt_id: input.attempt_id,
      call_kind: "model",
      model_call_id: input.model_call_id,
      tool_call_id: null,
      tool_sequence: null,
      call_sequence: input.turn_number,
      candidate_id: input.candidate_id,
      model_id: input.model_id,
      tool_name: null,
      tool_version: null,
      call_status: input.call_status,
      occurred_at: input.occurred_at,
      provider_request_id: input.provider_request_id,
      raw_usage: toRawUsageJson(input.raw_usage),
      usage_source: deriveUsageSource(input.raw_usage),
      pricing,
      price_snapshot: input.price_snapshot,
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
    await this.#insertUsageEvent({
      usage_event_id: derivedUsageEventId(`${input.attempt_id}:tool:${input.tool_sequence}`),
      run_id: input.run_id,
      attempt_id: input.attempt_id,
      call_kind: "tool",
      model_call_id: null,
      tool_call_id: input.tool_call_id,
      tool_sequence: input.tool_sequence,
      call_sequence: input.tool_sequence,
      candidate_id: input.candidate_id,
      model_id: null,
      tool_name: input.tool_name,
      tool_version: input.tool_version,
      call_status: input.call_status,
      occurred_at: input.occurred_at,
      provider_request_id: null,
      raw_usage: toRawUsageJson(input.raw_usage),
      usage_source: "provider",
      pricing,
      price_snapshot: input.price_snapshot,
    });
  }

  async #insertUsageEvent(event: PendingUsageEvent): Promise<void> {
    const { pricing, price_snapshot: snapshot } = event;
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${event.run_id} FOR UPDATE`;
      const inserted = await tx<{ usage_event_id: string }[]>`
        INSERT INTO cost_usage_events (
          usage_event_id, run_id, attempt_id, call_kind, model_call_id, tool_call_id, tool_sequence,
          call_sequence, candidate_id, model_id, tool_name, tool_version, call_status,
          occurred_at, provider_request_id, price_snapshot_id, price_snapshot_version,
          price_snapshot_hash, raw_usage, usage_source, cost_status, input_tokens,
          output_tokens, standardized_cost_usd, price_source, error
        ) VALUES (
          ${event.usage_event_id}, ${event.run_id}, ${event.attempt_id}, ${event.call_kind}, ${event.model_call_id}, ${event.tool_call_id}, ${event.tool_sequence},
          ${event.call_sequence}, ${event.candidate_id}, ${event.model_id}, ${event.tool_name}, ${event.tool_version}, ${event.call_status},
          ${event.occurred_at}, ${event.provider_request_id}, ${snapshot.price_snapshot_id},
          ${snapshot.version}, ${snapshot.content_hash},
          ${event.raw_usage === null ? null : tx.json(event.raw_usage as JSONValue)},
          ${event.usage_source}, ${pricing.cost_status}, ${pricing.input_tokens},
          ${pricing.output_tokens}, ${pricing.standardized_cost_usd},
          ${tx.json(pricing.price_source as unknown as JSONValue)}, ${pricing.error}
        )
        ON CONFLICT (usage_event_id) DO NOTHING
        RETURNING usage_event_id`;
      if (inserted.length > 0) {
        await appendRunEvent(tx, {
          run_id: event.run_id,
          attempt_id: event.attempt_id,
          event_type: "cost.usage.recorded",
          occurred_at: event.occurred_at,
          data: {
            usage_event_id: event.usage_event_id,
            call_kind: event.call_kind,
            model_call_id: event.model_call_id,
            tool_call_id: event.tool_call_id,
            cost_status: pricing.cost_status,
            standardized_cost_usd: pricing.standardized_cost_usd,
            provider_request_id: event.provider_request_id,
            price_snapshot_hash: snapshot.content_hash,
          },
        });
      }
      await refreshSummariesTx(tx, event.run_id, snapshot.currency);
    });
  }

  async refreshSummaries(
    runId: string,
    currency: string,
    options?: { readonly terminal?: boolean },
  ): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${runId} FOR UPDATE`;
      await refreshSummariesTx(tx, runId, currency, options?.terminal);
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
        SET cost_status = 'missing', cost_collection_fault = ${input.message},
            cost_summary = ${tx.json(attemptSummary as unknown as JSONValue)}
        WHERE attempt_id = ${input.attempt_id}`;
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: "cost.unavailable",
        occurred_at: input.occurred_at,
        data: { attempt_id: input.attempt_id, reason: input.message, cost_status: "missing" },
      });
    });
  }

  async recompute(runId: string, priceSnapshot: PriceSnapshot): Promise<RecomputedCostReport> {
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
      const persisted = await persistSummariesTx(tx, runId, recomputed, priceSnapshot.currency);
      return {
        cost_status: persisted.summary.status,
        cost: persisted.summary,
        attempts: persisted.attempts,
        usage_events: recomputed,
      };
    });
  }
}

async function refreshSummariesTx(
  tx: TransactionSql,
  runId: string,
  currency: string,
  terminalOverride?: boolean,
): Promise<void> {
  const rows = await tx<CostUsageEventRow[]>`
    SELECT * FROM cost_usage_events WHERE run_id = ${runId} ORDER BY call_sequence, usage_event_id`;
  await persistSummariesTx(tx, runId, rows.map(toUsageEventView), currency, terminalOverride);
}

async function persistSummariesTx(
  tx: TransactionSql,
  runId: string,
  events: readonly UsageEventView[],
  currency: string,
  terminalOverride?: boolean,
): Promise<{
  summary: CostSummary;
  attempts: readonly {
    attempt_id: string;
    cost_status: CostStatus;
    cost: CostSummary;
  }[];
}> {
  const [runRow] = await tx<
    { execution_status: string; cost_collection_fault: string | null }[]
  >`SELECT execution_status, cost_collection_fault FROM task_runs WHERE run_id = ${runId}`;
  const runTerminal = terminalOverride ?? runRow?.execution_status !== "running";
  const attemptRows = await tx<
    { attempt_id: string; execution_status: string; cost_collection_fault: string | null }[]
  >`SELECT attempt_id, execution_status, cost_collection_fault FROM attempts WHERE run_id = ${runId} ORDER BY attempt_number`;

  const attempts: {
    attempt_id: string;
    cost_status: CostStatus;
    cost: CostSummary;
  }[] = [];
  for (const attempt of attemptRows) {
    let attemptSummary = summarizeUsageCosts(
      events.filter((event) => event.attempt_id === attempt.attempt_id),
      {
        terminal: terminalOverride ?? attempt.execution_status !== "running",
        currency,
      },
    );
    if (attempt.cost_collection_fault !== null) {
      attemptSummary = missingCostSummary(attemptSummary);
    }
    await tx`
      UPDATE attempts
      SET cost_status = ${attemptSummary.status}, cost_summary = ${tx.json(attemptSummary as unknown as JSONValue)}
      WHERE run_id = ${runId} AND attempt_id = ${attempt.attempt_id}`;
    attempts.push({
      attempt_id: attempt.attempt_id,
      cost_status: attemptSummary.status,
      cost: attemptSummary,
    });
  }

  let runSummary = summarizeUsageCosts(events, { terminal: runTerminal, currency });
  if (runRow?.cost_collection_fault != null) {
    runSummary = missingCostSummary(runSummary);
  }
  await tx`
    UPDATE task_runs
    SET cost_status = ${runSummary.status}, cost_summary = ${tx.json(runSummary as unknown as JSONValue)}
    WHERE run_id = ${runId}`;
  return { summary: runSummary, attempts };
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
