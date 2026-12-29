export type CostStatus = "pending_aggregation" | "measured" | "estimated" | "missing";

export interface CostSummary {
  readonly status: CostStatus;
  readonly currency: string;
  readonly standardized_cost_usd: number | null;
  readonly priced_subtotal_usd: number;
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly usage_event_count: number;
  readonly model_call_count: number;
  readonly tool_call_count: number;
  readonly measured_count: number;
  readonly estimated_count: number;
  readonly missing_count: number;
}

export interface PriceSourceView {
  readonly price_snapshot_id: string;
  readonly version: string;
  readonly content_hash: string;
  readonly currency: string;
  readonly source: string;
  readonly effective_date: string;
  readonly entry: Record<string, unknown> | null;
}

export interface UsageEventView {
  readonly schema_version: 1;
  readonly usage_event_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly call_kind: "model" | "tool";
  readonly model_call_id: string | null;
  readonly tool_call_id: string | null;
  readonly call_sequence: number;
  readonly model_id: string | null;
  readonly tool_name: string | null;
  readonly tool_version: string | null;
  readonly call_status: string;
  readonly occurred_at: string;
  readonly provider_request_id: string | null;
  readonly price_snapshot: {
    readonly price_snapshot_id: string;
    readonly version: string;
    readonly content_hash: string;
  };
  readonly raw_usage: Record<string, unknown> | null;
  readonly usage_source: "provider" | "estimated" | "missing";
  readonly cost_status: "measured" | "estimated" | "missing";
  readonly input_tokens: number | null;
  readonly output_tokens: number | null;
  readonly standardized_cost_usd: number | null;
  readonly price_source: PriceSourceView;
  readonly error: string | null;
}
