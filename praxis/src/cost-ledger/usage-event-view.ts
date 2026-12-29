import type { UsageEventView } from "./types";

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

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
