import type {
  PriceEntry,
  PriceSnapshot,
  ToolPriceEntry,
} from "../evaluation-definition/manifest/types";
import type { CostStatus, CostSummary, PriceSourceView } from "./types";

export interface CallPricing {
  readonly cost_status: "measured" | "estimated" | "missing";
  readonly input_tokens: number | null;
  readonly output_tokens: number | null;
  readonly standardized_cost_usd: number | null;
  readonly price_source: PriceSourceView;
  readonly error: string | null;
}

export function priceSource(
  snapshot: PriceSnapshot,
  entry: PriceEntry | ToolPriceEntry | null,
): PriceSourceView {
  return {
    price_snapshot_id: snapshot.price_snapshot_id,
    version: snapshot.version,
    content_hash: snapshot.content_hash,
    currency: snapshot.currency,
    source: snapshot.source,
    effective_date: snapshot.effective_date,
    entry: entry === null ? null : (structuredClone(entry) as unknown as Record<string, unknown>),
  };
}

export function deriveUsageSource(rawUsage: unknown): "provider" | "estimated" | "missing" {
  if (!isRecord(rawUsage)) return "missing";
  return rawUsage.source === "estimated" ? "estimated" : "provider";
}

export function priceModelUsage(input: {
  readonly rawUsage: unknown;
  readonly modelId: string;
  readonly candidateId: string;
  readonly priceSnapshot: PriceSnapshot;
}): CallPricing {
  const { rawUsage, modelId, candidateId, priceSnapshot } = input;
  const entry = priceSnapshot.entries.find(
    (candidate) => candidate.candidate_id === candidateId && candidate.model_id === modelId,
  );
  const source = priceSource(priceSnapshot, entry ?? null);
  try {
    if (entry === undefined) {
      return missingPricing(
        source,
        `no frozen price snapshot entry for candidate ${candidateId} model ${modelId}`,
      );
    }
    if (rawUsage === null || rawUsage === undefined) {
      return missingPricing(source, "physical model call returned no usage");
    }
    const tokens = normalizeTokenUsage(rawUsage);
    if (!tokens.ok) {
      return missingPricing(source, tokens.reason);
    }
    const cost = roundCost(
      (tokens.inputTokens * entry.input_price + tokens.outputTokens * entry.output_price) /
        1_000_000,
    );
    const usageSource = deriveUsageSource(rawUsage);
    return {
      cost_status: usageSource === "estimated" ? "estimated" : "measured",
      input_tokens: tokens.inputTokens,
      output_tokens: tokens.outputTokens,
      standardized_cost_usd: cost,
      price_source: source,
      error: null,
    };
  } catch (error) {
    return missingPricing(source, `cost normalization fault: ${describeError(error)}`);
  }
}

export function priceToolUsage(input: {
  readonly rawUsage: unknown;
  readonly toolName: string;
  readonly toolVersion: string;
  readonly callStatus?: string;
  readonly priceSnapshot: PriceSnapshot;
}): CallPricing {
  const { rawUsage, toolName, toolVersion, callStatus, priceSnapshot } = input;
  const entry = (priceSnapshot.tool_entries ?? []).find(
    (candidate) =>
      candidate.tool_name === toolName &&
      (candidate.version === undefined || candidate.version === toolVersion),
  );
  const source = priceSource(priceSnapshot, entry ?? null);
  if (callStatus === "denied") {
    return {
      cost_status: "measured",
      input_tokens: null,
      output_tokens: null,
      standardized_cost_usd: 0,
      price_source: source,
      error: null,
    };
  }
  try {
    if (entry === undefined) {
      return missingPricing(source, `no frozen tool price entry for ${toolName}@${toolVersion}`);
    }
    const durationMs = isRecord(rawUsage) ? rawUsage.duration_ms : undefined;
    if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) {
      return missingPricing(source, "tool raw usage has no valid non-negative duration_ms");
    }
    const cost = roundCost(
      entry.billing_unit === "per_call" ? entry.price : (entry.price * durationMs) / 1000,
    );
    return {
      cost_status: "measured",
      input_tokens: null,
      output_tokens: null,
      standardized_cost_usd: cost,
      price_source: source,
      error: null,
    };
  } catch (error) {
    return missingPricing(source, `tool cost normalization fault: ${describeError(error)}`);
  }
}

export interface SummarizableUsageEvent {
  readonly call_kind: "model" | "tool";
  readonly cost_status: "measured" | "estimated" | "missing";
  readonly standardized_cost_usd: number | null;
  readonly input_tokens: number | null;
  readonly output_tokens: number | null;
}

export function summarizeUsageCosts(
  events: readonly SummarizableUsageEvent[],
  options: { readonly terminal: boolean; readonly currency: string },
): CostSummary {
  const measuredCount = events.filter((event) => event.cost_status === "measured").length;
  const estimatedCount = events.filter((event) => event.cost_status === "estimated").length;
  const missingCount = events.filter((event) => event.cost_status === "missing").length;
  const pricedSubtotal = roundCost(
    events.reduce(
      (total, event) =>
        total + (event.standardized_cost_usd !== null ? event.standardized_cost_usd : 0),
      0,
    ),
  );
  const status: CostStatus =
    events.length === 0
      ? options.terminal
        ? "measured"
        : "pending_aggregation"
      : missingCount > 0
        ? "missing"
        : estimatedCount > 0
          ? "estimated"
          : "measured";
  return {
    status,
    currency: options.currency,
    standardized_cost_usd:
      status === "missing" || status === "pending_aggregation" ? null : pricedSubtotal,
    priced_subtotal_usd: pricedSubtotal,
    input_tokens: events.reduce((total, event) => total + (event.input_tokens ?? 0), 0),
    output_tokens: events.reduce((total, event) => total + (event.output_tokens ?? 0), 0),
    usage_event_count: events.length,
    model_call_count: events.filter((event) => event.call_kind === "model").length,
    tool_call_count: events.filter((event) => event.call_kind === "tool").length,
    measured_count: measuredCount,
    estimated_count: estimatedCount,
    missing_count: missingCount,
  };
}

export function emptyCostSummary(currency: string): CostSummary {
  return summarizeUsageCosts([], { terminal: false, currency });
}

export function missingCostSummary(summary: CostSummary): CostSummary {
  return { ...summary, status: "missing", standardized_cost_usd: null };
}

function missingPricing(source: PriceSourceView, reason: string): CallPricing {
  return {
    cost_status: "missing",
    input_tokens: null,
    output_tokens: null,
    standardized_cost_usd: null,
    price_source: source,
    error: reason,
  };
}

export function normalizeTokenUsage(
  rawUsage: unknown,
): { ok: true; inputTokens: number; outputTokens: number } | { ok: false; reason: string } {
  if (!isRecord(rawUsage)) {
    return { ok: false, reason: "raw usage is not a JSON object" };
  }
  const { input_tokens: inputTokens, output_tokens: outputTokens } = rawUsage;
  if (
    typeof inputTokens !== "number" ||
    !Number.isInteger(inputTokens) ||
    inputTokens < 0 ||
    typeof outputTokens !== "number" ||
    !Number.isInteger(outputTokens) ||
    outputTokens < 0
  ) {
    return {
      ok: false,
      reason: `raw usage tokens cannot be normalized to non-negative integers: ${JSON.stringify(rawUsage)}`,
    };
  }
  return { ok: true, inputTokens, outputTokens };
}

export function roundCost(value: number): number {
  const rounded = Math.round(value * 1e12) / 1e12;
  return rounded === 0 ? 0 : rounded;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
