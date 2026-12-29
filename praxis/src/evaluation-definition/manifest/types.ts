export type DisclosureLevel = "public" | "controlled" | "internal";
export type Formality = "formal" | "informal";

export interface ComponentBase {
  readonly schema_version: 1;
  readonly disclosure_level: DisclosureLevel;
  readonly content_hash: string;
}

export interface Task {
  readonly task_id: string;
  readonly public_code: string;
  readonly title: string;
  readonly prompt?: string;
  readonly task_family: string;
  readonly world_ids: readonly string[];
  readonly scorer_ids: readonly string[];
}

export interface TaskSet extends ComponentBase {
  readonly task_set_id: string;
  readonly version: string;
  readonly formality: Formality;
  readonly tasks: readonly Task[];
}

export interface World extends ComponentBase {
  readonly world_id: string;
  readonly version: string;
  readonly snapshot_hash: string;
  readonly snapshot_ref: string;
  readonly description?: string;
}

export interface AttemptBudget {
  readonly max_model_turns: number;
  readonly max_tool_calls: number;
  readonly max_billed_tokens: number;
  readonly max_wall_clock_seconds: number;
  readonly max_standardized_cost_usd: number;
}

export interface CallTimeouts {
  readonly model_call_seconds: number;
  readonly tool_call_seconds: number;
}

export type RetryableFailure =
  | "rate_limit"
  | "server_error"
  | "network_interruption"
  | "model_timeout";

export interface BackoffPolicy {
  readonly base_seconds: number;
  readonly multiplier: number;
  readonly max_seconds: number;
  readonly jitter: "full_jitter" | "equal_jitter";
}

export interface RetryPolicy {
  readonly max_attempts: number;
  readonly retryable_failures: readonly RetryableFailure[];
  readonly backoff: BackoffPolicy;
}

export interface ConcurrencyLimits {
  readonly global: number;
  readonly per_candidate: number;
}

export interface ContextPolicy {
  readonly strategy: "keep_recent_turns" | "fail_on_overflow";
  readonly max_input_tokens: number;
}

export interface AllowedToolReference {
  readonly name: string;
  readonly version: string;
}

export interface CommonTaskConfig extends ComponentBase {
  readonly common_config_id: string;
  readonly version: string;
  readonly context_policy?: ContextPolicy;
  readonly tools: readonly AllowedToolReference[];
  readonly budget: AttemptBudget;
  readonly timeouts: CallTimeouts;
  readonly retry_policy: RetryPolicy;
  readonly concurrency: ConcurrencyLimits;
}

export type AdapterKind = "fake" | "openai" | "anthropic" | "google";

export interface CandidateModel {
  readonly provider: string;
  readonly model_id: string;
}

export interface CandidateAdapter {
  readonly kind: AdapterKind;
  readonly adapter_version: string;
  readonly version_fingerprint: string;
}

export interface Candidate extends ComponentBase {
  readonly candidate_id: string;
  readonly version: string;
  readonly formality: Formality;
  readonly model: CandidateModel;
  readonly adapter: CandidateAdapter;
}

export type ScorerKind = "deterministic" | "llm_judge" | "human" | "hybrid";

export interface JudgeReference {
  readonly model_id: string;
  readonly judge_version: string;
}

export interface Scorer extends ComponentBase {
  readonly scorer_id: string;
  readonly version: string;
  readonly kind: ScorerKind;
  readonly judge?: JudgeReference;
}

export interface StatisticalPlan extends ComponentBase {
  readonly statistical_plan_id: string;
  readonly version: string;
  readonly method_id: string;
  readonly method_version: string;
}

export interface PriceEntry {
  readonly candidate_id: string;
  readonly model_id: string;
  readonly region: string;
  readonly billing_unit: "per_million_tokens";
  readonly input_price: number;
  readonly output_price: number;
}

export interface ToolPriceEntry {
  readonly tool_name: string;
  readonly version?: string;
  readonly billing_unit: "per_call" | "per_second";
  readonly price: number;
}

export interface PriceSnapshot extends ComponentBase {
  readonly price_snapshot_id: string;
  readonly version: string;
  readonly currency: string;
  readonly effective_date: string;
  readonly source: string;
  readonly entries: readonly PriceEntry[];
  readonly tool_entries?: readonly ToolPriceEntry[];
}

export interface EvidenceSchema extends ComponentBase {
  readonly evidence_schema_id: string;
  readonly version: string;
}

export interface PlanExpansion {
  readonly repetitions: number;
  readonly random_seed: string;
}

export interface EvaluationManifest {
  readonly schema_version: 1;
  readonly manifest_id: string;
  readonly manifest_version: string;
  readonly formality: Formality;
  readonly disclosure_level: DisclosureLevel;
  readonly content_hash: string;
  readonly task_set: TaskSet;
  readonly worlds: readonly World[];
  readonly common_config: CommonTaskConfig;
  readonly candidates: readonly Candidate[];
  readonly scorers: readonly Scorer[];
  readonly statistical_plan: StatisticalPlan;
  readonly price_snapshot: PriceSnapshot;
  readonly evidence_schema: EvidenceSchema;
  readonly plan: PlanExpansion;
}

export interface ManifestIdentity {
  readonly manifest_id: string;
  readonly manifest_version: string;
  readonly schema_version: number;
  readonly formality: Formality;
  readonly disclosure_level: DisclosureLevel;
  readonly content_hash: string;
}

export type HashedComponent =
  | TaskSet
  | World
  | CommonTaskConfig
  | Candidate
  | Scorer
  | StatisticalPlan
  | PriceSnapshot
  | EvidenceSchema;
