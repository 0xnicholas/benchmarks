import { createHash } from "node:crypto";
import type { JSONValue, Sql, TransactionSql } from "postgres";
import { emptyCostSummary, normalizeTokenUsage } from "../../cost-ledger/pricing";
import { toUsageEventView, type CostUsageEventRow } from "../../cost-ledger/usage-event-view";
import type { CostStatus, CostSummary, UsageEventView } from "../../cost-ledger/types";
import type { ModelUsage } from "../../task-execution/model-adapter";

export type { CostStatus };

export const INFORMAL_RUN_NOTICE =
  "Informal synthetic development run output; not a formal evaluation result.";
export const INFORMAL_DELIVERABLE_NOTICE =
  "Informal fake deliverable; not for evaluation release or model ranking.";

export type ExecutionStatus = "running" | "succeeded" | "failed";
export type ValidityStatus = "valid" | "pending_approval" | "invalid";
export type ScoringStatus = "pending" | "scored";

export interface FailureView {
  readonly kind: string;
  readonly message: string;
  readonly failure_class?: string;
  readonly provider_request_id?: string | null;
  readonly budget?: string;
}

export interface MessageView {
  readonly role: "system" | "user" | "assistant" | "tool";
  readonly content: string;
  readonly tool_calls?: readonly {
    readonly id: string;
    readonly name: string;
    readonly arguments: Record<string, unknown>;
    readonly version?: string;
  }[];
  readonly tool_call_id?: string;
  readonly name?: string;
}

export interface ModelCallRecordInput {
  readonly turn_number: number;
  readonly request_messages: readonly MessageView[];
  readonly response: {
    readonly content: string;
    readonly version_fingerprint: string;
    readonly provider_request_id: string;
    readonly usage: ModelUsage | null;
    readonly deliverables: readonly {
      readonly name: string;
      readonly media_type: string;
      readonly content: string;
    }[];
  } | null;
  readonly error: {
    readonly failure_class: string;
    readonly message: string;
    readonly provider_request_id: string | null;
    readonly usage?: ModelUsage | null;
  } | null;
}

export interface RunRecordView {
  readonly schema_version: 1;
  readonly run_id: string;
  readonly plan_id: string;
  readonly manifest: {
    readonly manifest_id: string;
    readonly manifest_version: string;
    readonly content_hash: string;
  };
  readonly task_id: string;
  readonly public_code: string;
  readonly world_id: string;
  readonly candidate_id: string;
  readonly blinded_candidate_id: string;
  readonly repetition: number;
  readonly common_config: {
    readonly common_config_id: string;
    readonly version: string;
    readonly content_hash: string;
  };
  readonly price_snapshot: {
    readonly price_snapshot_id: string;
    readonly version: string;
    readonly content_hash: string;
  };
  readonly formality: "formal" | "informal";
  readonly notice: string;
  readonly execution_status: ExecutionStatus;
  readonly validity_status: ValidityStatus;
  readonly scoring_status: ScoringStatus;
  readonly cost_status: CostStatus;
  readonly cost: CostSummary;
  readonly stop_reason: string | null;
  readonly failure: FailureView | null;
  readonly started_at: string;
  readonly finished_at: string | null;
}

export interface ModelCallView {
  readonly model_call_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly turn_number: number;
  readonly model_id: string;
  readonly version_fingerprint: string | null;
  readonly provider_request_id: string | null;
  readonly status: "succeeded" | "transport_error";
  readonly request_messages: readonly MessageView[];
  readonly response_content: string | null;
  readonly usage: ModelUsage | null;
  readonly error: {
    readonly failure_class: string;
    readonly message: string;
    readonly provider_request_id: string | null;
  } | null;
  readonly created_at: string;
}

export interface DeliverableView {
  readonly deliverable_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly model_call_id: string | null;
  readonly deliverable_index: number;
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
  readonly content_sha256: string;
  readonly source: "model_response" | "sandbox";
  readonly source_path: string | null;
  readonly formality: "informal";
  readonly notice: string;
  readonly created_at: string;
}

export type ToolCallStatus = "succeeded" | "failed" | "denied";

export interface ToolArtifactEntry {
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
  readonly content_sha256: string;
}

export interface ToolCallErrorEntry {
  readonly code: string;
  readonly message: string;
}

export interface ToolCallRecordInput {
  readonly tool_call_id: string;
  readonly name: string;
  readonly version: string;
  readonly sequence: number;
  readonly turn_number: number;
  readonly model_call_id: string | null;
  readonly status: ToolCallStatus;
  readonly input: Record<string, unknown>;
  readonly output: unknown;
  readonly artifacts: readonly ToolArtifactEntry[];
  readonly error: ToolCallErrorEntry | null;
  readonly duration_ms: number;
}

export interface SandboxResourceView {
  readonly tool_invocations: number;
  readonly files_created: number;
  readonly files_updated: number;
  readonly messages_sent: number;
  readonly records_updated: number;
  readonly duration_ms: number;
}

export interface SandboxCollectionInput {
  readonly deliverables: readonly {
    readonly name: string;
    readonly media_type: string;
    readonly content: string;
    readonly source_path: string;
  }[];
  readonly business_state: Record<string, unknown>;
  readonly resources: SandboxResourceView;
}

export interface ToolCallView {
  readonly tool_call_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly model_call_id: string | null;
  readonly turn_number: number;
  readonly sequence: number;
  readonly name: string;
  readonly version: string;
  readonly status: ToolCallStatus;
  readonly input: Record<string, unknown>;
  readonly output: unknown;
  readonly artifacts: readonly ToolArtifactEntry[];
  readonly error: ToolCallErrorEntry | null;
  readonly duration_ms: number;
  readonly created_at: string;
}

export interface SandboxOutcomeView {
  readonly sandbox_id: string;
  readonly world_id: string;
  readonly snapshot_hash: string;
  readonly business_state: Record<string, unknown>;
  readonly resources: SandboxResourceView;
  readonly collected_at: string;
}

export interface AttemptView {
  readonly attempt_id: string;
  readonly run_id: string;
  readonly attempt_number: number;
  readonly execution_status: ExecutionStatus;
  readonly stop_reason: string | null;
  readonly failure: FailureView | null;
  readonly adapter: {
    readonly kind: string;
    readonly adapter_version: string;
    readonly expected_version_fingerprint: string;
    readonly reported_version_fingerprint: string | null;
  };
  readonly started_at: string;
  readonly finished_at: string | null;
  readonly cost_status: CostStatus;
  readonly cost: CostSummary;
  readonly model_calls: readonly ModelCallView[];
  readonly deliverables: readonly DeliverableView[];
  readonly tool_calls: readonly ToolCallView[];
  readonly usage_events: readonly UsageEventView[];
  readonly sandbox: SandboxOutcomeView | null;
}

export interface RunEventView {
  readonly run_id: string;
  readonly sequence: number;
  readonly attempt_id: string | null;
  readonly event_type: string;
  readonly schema_version: 1;
  readonly occurred_at: string;
  readonly data: Record<string, unknown>;
}

export interface RunDetailView {
  readonly run: RunRecordView;
  readonly attempts: readonly AttemptView[];
  readonly events: readonly RunEventView[];
}

export interface NewRunInput {
  readonly run_id: string;
  readonly plan_id: string;
  readonly plan_position: number;
  readonly manifest_id: string;
  readonly manifest_version: string;
  readonly manifest_content_hash: string;
  readonly task_id: string;
  readonly public_code: string;
  readonly world_id: string;
  readonly candidate_id: string;
  readonly blinded_candidate_id: string;
  readonly repetition: number;
  readonly wave: number;
  readonly stratum: number;
  readonly common_config_id: string;
  readonly common_config_version: string;
  readonly common_config_hash: string;
  readonly price_snapshot_id: string;
  readonly price_snapshot_version: string;
  readonly price_snapshot_hash: string;
  readonly formality: "formal" | "informal";
  readonly attempt_id: string;
  readonly adapter_kind: string;
  readonly adapter_version: string;
  readonly expected_version_fingerprint: string;
  readonly started_at: string;
}

type Executor = Sql | TransactionSql;

interface RunRow {
  readonly run_id: string;
  readonly plan_id: string;
  readonly manifest_id: string;
  readonly manifest_version: string;
  readonly manifest_content_hash: string;
  readonly task_id: string;
  readonly public_code: string;
  readonly world_id: string;
  readonly candidate_id: string;
  readonly blinded_candidate_id: string;
  readonly repetition: number;
  readonly common_config_id: string;
  readonly common_config_version: string;
  readonly common_config_hash: string;
  readonly price_snapshot_id: string;
  readonly price_snapshot_version: string;
  readonly price_snapshot_hash: string;
  readonly formality: "formal" | "informal";
  readonly execution_status: ExecutionStatus;
  readonly validity_status: ValidityStatus;
  readonly scoring_status: ScoringStatus;
  readonly cost_status: CostStatus;
  readonly cost_summary: CostSummary | null;
  readonly stop_reason: string | null;
  readonly failure: FailureView | null;
  readonly started_at: Date | string;
  readonly finished_at: Date | string | null;
}

interface AttemptRow {
  readonly attempt_id: string;
  readonly run_id: string;
  readonly attempt_number: number;
  readonly execution_status: ExecutionStatus;
  readonly stop_reason: string | null;
  readonly failure: FailureView | null;
  readonly adapter_kind: string;
  readonly adapter_version: string;
  readonly expected_version_fingerprint: string;
  readonly reported_version_fingerprint: string | null;
  readonly cost_status: CostStatus;
  readonly cost_summary: CostSummary | null;
  readonly started_at: Date | string;
  readonly finished_at: Date | string | null;
}

interface ModelCallRow {
  readonly model_call_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly turn_number: number;
  readonly model_id: string;
  readonly version_fingerprint: string | null;
  readonly provider_request_id: string | null;
  readonly status: "succeeded" | "transport_error";
  readonly request_messages: MessageView[];
  readonly response_content: string | null;
  readonly usage: ModelUsage | null;
  readonly error: ModelCallView["error"];
  readonly created_at: Date | string;
}

interface DeliverableRow {
  readonly deliverable_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly model_call_id: string | null;
  readonly deliverable_index: number;
  readonly name: string;
  readonly media_type: string;
  readonly content: string;
  readonly content_sha256: string;
  readonly source: "model_response" | "sandbox";
  readonly source_path: string | null;
  readonly formality: "informal";
  readonly notice: string;
  readonly created_at: Date | string;
}

interface ToolCallRow {
  readonly tool_call_id: string;
  readonly run_id: string;
  readonly attempt_id: string;
  readonly model_call_id: string | null;
  readonly turn_number: number;
  readonly sequence: number;
  readonly name: string;
  readonly version: string;
  readonly status: ToolCallStatus;
  readonly input: Record<string, unknown>;
  readonly output: unknown;
  readonly artifacts: readonly ToolArtifactEntry[] | string;
  readonly error: ToolCallErrorEntry | null;
  readonly duration_ms: number;
  readonly created_at: Date | string;
}

interface SandboxOutcomeRow {
  readonly attempt_id: string;
  readonly sandbox_id: string;
  readonly world_id: string;
  readonly snapshot_hash: string;
  readonly business_state: Record<string, unknown>;
  readonly resources: SandboxResourceView;
  readonly collected_at: Date | string;
}

interface EventRow {
  readonly run_id: string;
  readonly sequence: number;
  readonly attempt_id: string | null;
  readonly event_type: string;
  readonly occurred_at: Date | string;
  readonly data: Record<string, unknown>;
}

export class PostgresRunStore {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async findByRunId(runId: string): Promise<RunDetailView | undefined> {
    return this.#sql.begin("isolation level repeatable read read only", async (tx) => {
      const [row] = await tx<RunRow[]>`SELECT * FROM task_runs WHERE run_id = ${runId}`;
      if (row === undefined) {
        return undefined;
      }
      const attempts = await tx<AttemptRow[]>`
        SELECT * FROM attempts WHERE run_id = ${runId} ORDER BY attempt_number`;
      const calls = await tx<ModelCallRow[]>`
        SELECT * FROM model_calls WHERE run_id = ${runId} ORDER BY attempt_id, turn_number`;
      const deliverables = await tx<DeliverableRow[]>`
        SELECT * FROM attempt_deliverables WHERE run_id = ${runId} ORDER BY attempt_id, deliverable_index`;
      const toolCalls = await tx<ToolCallRow[]>`
        SELECT * FROM tool_calls WHERE run_id = ${runId} ORDER BY attempt_id, sequence`;
      const sandboxOutcomes = await tx<SandboxOutcomeRow[]>`
        SELECT * FROM attempt_sandbox_outcomes WHERE run_id = ${runId}`;
      const usageRows = await tx<CostUsageEventRow[]>`
        SELECT * FROM cost_usage_events WHERE run_id = ${runId} ORDER BY occurred_at, call_sequence, usage_event_id`;
      const events = await tx<EventRow[]>`
        SELECT * FROM run_events WHERE run_id = ${runId} ORDER BY sequence`;
      const usageEvents = usageRows.map(toUsageEventView);

      return {
        run: {
          schema_version: 1,
          run_id: row.run_id,
          plan_id: row.plan_id,
          manifest: {
            manifest_id: row.manifest_id,
            manifest_version: row.manifest_version,
            content_hash: row.manifest_content_hash,
          },
          task_id: row.task_id,
          public_code: row.public_code,
          world_id: row.world_id,
          candidate_id: row.candidate_id,
          blinded_candidate_id: row.blinded_candidate_id,
          repetition: row.repetition,
          common_config: {
            common_config_id: row.common_config_id,
            version: row.common_config_version,
            content_hash: row.common_config_hash,
          },
          price_snapshot: {
            price_snapshot_id: row.price_snapshot_id,
            version: row.price_snapshot_version,
            content_hash: row.price_snapshot_hash,
          },
          formality: row.formality,
          notice: INFORMAL_RUN_NOTICE,
          execution_status: row.execution_status,
          validity_status: row.validity_status,
          scoring_status: row.scoring_status,
          cost_status: row.cost_status,
          cost: row.cost_summary ?? emptyCostSummary("USD"),
          stop_reason: row.stop_reason,
          failure: row.failure,
          started_at: toIso(row.started_at),
          finished_at: row.finished_at === null ? null : toIso(row.finished_at),
        },
        attempts: attempts.map((attempt) => ({
          attempt_id: attempt.attempt_id,
          run_id: attempt.run_id,
          attempt_number: attempt.attempt_number,
          execution_status: attempt.execution_status,
          stop_reason: attempt.stop_reason,
          failure: attempt.failure,
          adapter: {
            kind: attempt.adapter_kind,
            adapter_version: attempt.adapter_version,
            expected_version_fingerprint: attempt.expected_version_fingerprint,
            reported_version_fingerprint: attempt.reported_version_fingerprint,
          },
          started_at: toIso(attempt.started_at),
          finished_at: attempt.finished_at === null ? null : toIso(attempt.finished_at),
          cost_status: attempt.cost_status,
          cost: attempt.cost_summary ?? emptyCostSummary("USD"),
          usage_events: usageEvents.filter((event) => event.attempt_id === attempt.attempt_id),
          model_calls: calls
            .filter((call) => call.attempt_id === attempt.attempt_id)
            .map((call) => ({
              model_call_id: call.model_call_id,
              run_id: call.run_id,
              attempt_id: call.attempt_id,
              turn_number: call.turn_number,
              model_id: call.model_id,
              version_fingerprint: call.version_fingerprint,
              provider_request_id: call.provider_request_id,
              status: call.status,
              request_messages: call.request_messages,
              response_content: call.response_content,
              usage: call.usage,
              error: call.error,
              created_at: toIso(call.created_at),
            })),
          deliverables: deliverables
            .filter((item) => item.attempt_id === attempt.attempt_id)
            .map((item) => ({
              deliverable_id: item.deliverable_id,
              run_id: item.run_id,
              attempt_id: item.attempt_id,
              model_call_id: item.model_call_id,
              deliverable_index: item.deliverable_index,
              name: item.name,
              media_type: item.media_type,
              content: item.content,
              content_sha256: item.content_sha256,
              source: item.source,
              source_path: item.source_path,
              formality: item.formality,
              notice: item.notice,
              created_at: toIso(item.created_at),
            })),
          tool_calls: toolCalls
            .filter((call) => call.attempt_id === attempt.attempt_id)
            .map((call) => ({
              tool_call_id: call.tool_call_id,
              run_id: call.run_id,
              attempt_id: call.attempt_id,
              model_call_id: call.model_call_id,
              turn_number: call.turn_number,
              sequence: call.sequence,
              name: call.name,
              version: call.version,
              status: call.status,
              input: call.input,
              output: call.output,
              artifacts:
                typeof call.artifacts === "string" ? JSON.parse(call.artifacts) : call.artifacts,
              error: call.error,
              duration_ms: call.duration_ms,
              created_at: toIso(call.created_at),
            })),
          sandbox: (() => {
            const outcome = sandboxOutcomes.find((item) => item.attempt_id === attempt.attempt_id);
            return outcome === undefined
              ? null
              : {
                  sandbox_id: outcome.sandbox_id,
                  world_id: outcome.world_id,
                  snapshot_hash: outcome.snapshot_hash,
                  business_state: outcome.business_state,
                  resources: outcome.resources,
                  collected_at: toIso(outcome.collected_at),
                };
          })(),
        })),
        events: events.map((event) => ({
          run_id: event.run_id,
          sequence: event.sequence,
          attempt_id: event.attempt_id,
          event_type: event.event_type,
          schema_version: 1,
          occurred_at: toIso(event.occurred_at),
          data: event.data,
        })),
      };
    });
  }

  async createRunning(input: NewRunInput): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`
        INSERT INTO task_runs (
          run_id, plan_id, plan_position, manifest_id, manifest_version, manifest_content_hash,
          task_id, public_code, world_id, candidate_id, blinded_candidate_id, repetition, wave, stratum,
          common_config_id, common_config_version, common_config_hash,
          price_snapshot_id, price_snapshot_version, price_snapshot_hash,
          formality, execution_status, validity_status, scoring_status, cost_status, started_at
        ) VALUES (
          ${input.run_id}, ${input.plan_id}, ${input.plan_position}, ${input.manifest_id}, ${input.manifest_version}, ${input.manifest_content_hash},
          ${input.task_id}, ${input.public_code}, ${input.world_id}, ${input.candidate_id}, ${input.blinded_candidate_id}, ${input.repetition}, ${input.wave}, ${input.stratum},
          ${input.common_config_id}, ${input.common_config_version}, ${input.common_config_hash},
          ${input.price_snapshot_id}, ${input.price_snapshot_version}, ${input.price_snapshot_hash},
          ${input.formality}, 'running', 'valid', 'pending', 'pending_aggregation', ${input.started_at}
        )`;
      await tx`
        INSERT INTO attempts (
          attempt_id, run_id, attempt_number, execution_status,
          adapter_kind, adapter_version, expected_version_fingerprint, started_at
        ) VALUES (
          ${input.attempt_id}, ${input.run_id}, 1, 'running',
          ${input.adapter_kind}, ${input.adapter_version}, ${input.expected_version_fingerprint}, ${input.started_at}
        )`;
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: null,
        event_type: "run.started",
        occurred_at: input.started_at,
        data: {
          plan_id: input.plan_id,
          manifest_id: input.manifest_id,
          manifest_version: input.manifest_version,
          manifest_content_hash: input.manifest_content_hash,
          task_id: input.task_id,
          public_code: input.public_code,
          world_id: input.world_id,
          candidate_id: input.candidate_id,
          blinded_candidate_id: input.blinded_candidate_id,
        },
      });
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: "attempt.started",
        occurred_at: input.started_at,
        data: { attempt_id: input.attempt_id, attempt_number: 1 },
      });
    });
  }

  async recordModelCall(
    input: {
      readonly run_id: string;
      readonly attempt_id: string;
      readonly model_id: string;
      readonly model_call_id: string;
      readonly occurred_at: string;
    } & ModelCallRecordInput,
  ): Promise<void> {
    const response = input.response;
    const usageTokens = response === null ? null : normalizeTokenUsage(response.usage);
    const normalizedUsage =
      usageTokens !== null && usageTokens.ok
        ? {
            input_tokens: usageTokens.inputTokens,
            output_tokens: usageTokens.outputTokens,
            ...(response?.usage?.source !== undefined ? { source: response.usage.source } : {}),
          }
        : null;
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${input.run_id} FOR UPDATE`;
      await tx`
        INSERT INTO model_calls (
          model_call_id, run_id, attempt_id, turn_number, model_id, version_fingerprint,
          provider_request_id, status, request_messages, response_content, usage, error, created_at
        ) VALUES (
          ${input.model_call_id}, ${input.run_id}, ${input.attempt_id}, ${input.turn_number}, ${input.model_id},
          ${response?.version_fingerprint ?? null},
          ${response?.provider_request_id ?? input.error?.provider_request_id ?? null},
          ${response !== null ? "succeeded" : "transport_error"},
          ${tx.json(input.request_messages as unknown as JSONValue)},
          ${response?.content ?? null},
          ${normalizedUsage === null ? null : tx.json(normalizedUsage as unknown as JSONValue)},
          ${input.error === null ? null : tx.json(modelCallErrorJson(input.error))},
          ${input.occurred_at}
        )`;

      const [indexRow] = await tx<{ next_index: number }[]>`
        SELECT COALESCE(MAX(deliverable_index) + 1, 0)::int AS next_index
        FROM attempt_deliverables WHERE attempt_id = ${input.attempt_id}`;
      const baseIndex = indexRow?.next_index ?? 0;
      const deliverables = (response?.deliverables ?? []).map((item, index) => ({
        deliverable_id: derivedId("del", `${input.model_call_id}:${index}`),
        deliverable_index: baseIndex + index,
        name: item.name,
        media_type: item.media_type,
        content: item.content,
        content_sha256: `sha256:${createHash("sha256").update(item.content, "utf8").digest("hex")}`,
      }));
      for (const deliverable of deliverables) {
        await tx`
          INSERT INTO attempt_deliverables (
            deliverable_id, run_id, attempt_id, model_call_id, deliverable_index, name, media_type,
            content, content_sha256, formality, notice, created_at
          ) VALUES (
            ${deliverable.deliverable_id}, ${input.run_id}, ${input.attempt_id}, ${input.model_call_id}, ${deliverable.deliverable_index},
            ${deliverable.name}, ${deliverable.media_type}, ${deliverable.content}, ${deliverable.content_sha256},
            'informal', ${INFORMAL_DELIVERABLE_NOTICE}, ${input.occurred_at}
          )`;
      }
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: response !== null ? "model.call.succeeded" : "model.call.transport_error",
        occurred_at: input.occurred_at,
        data: {
          model_call_id: input.model_call_id,
          attempt_id: input.attempt_id,
          turn_number: input.turn_number,
          status: response !== null ? "succeeded" : "transport_error",
          ...(response !== null
            ? { usage: normalizedUsage }
            : { error: input.error === null ? null : modelCallErrorJson(input.error) }),
        },
      });
      for (const deliverable of deliverables) {
        await appendRunEvent(tx, {
          run_id: input.run_id,
          attempt_id: input.attempt_id,
          event_type: "deliverable.recorded",
          occurred_at: input.occurred_at,
          data: {
            deliverable_id: deliverable.deliverable_id,
            attempt_id: input.attempt_id,
            model_call_id: input.model_call_id,
            name: deliverable.name,
            content_sha256: deliverable.content_sha256,
          },
        });
      }
    });
  }

  async recordToolCall(
    input: {
      readonly run_id: string;
      readonly attempt_id: string;
      readonly occurred_at: string;
    } & ToolCallRecordInput,
  ): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${input.run_id} FOR UPDATE`;
      await tx`
        INSERT INTO tool_calls (
          tool_call_id, run_id, attempt_id, model_call_id, turn_number, sequence, name, version,
          status, input, output, artifacts, error, duration_ms, created_at
        ) VALUES (
          ${input.tool_call_id}, ${input.run_id}, ${input.attempt_id}, ${input.model_call_id},
          ${input.turn_number}, ${input.sequence}, ${input.name}, ${input.version}, ${input.status},
          ${tx.json(input.input as JSONValue)},
          ${input.output === null || input.output === undefined ? null : tx.json(input.output as JSONValue)},
          ${tx.json(input.artifacts as unknown as JSONValue)},
          ${input.error === null ? null : tx.json(input.error as unknown as JSONValue)},
          ${input.duration_ms}, ${input.occurred_at}
        )`;
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: `tool.call.${input.status}`,
        occurred_at: input.occurred_at,
        data: {
          tool_call_id: input.tool_call_id,
          model_call_id: input.model_call_id,
          name: input.name,
          version: input.version,
          sequence: input.sequence,
          turn_number: input.turn_number,
          status: input.status,
          duration_ms: input.duration_ms,
          artifacts: input.artifacts.map((artifact) => ({
            name: artifact.name,
            content_sha256: artifact.content_sha256,
          })),
          ...(input.error !== null ? { error: input.error } : {}),
        },
      });
    });
  }

  async recordSandboxCreated(input: {
    readonly run_id: string;
    readonly attempt_id: string;
    readonly sandbox_id: string;
    readonly world_id: string;
    readonly snapshot_hash: string;
    readonly occurred_at: string;
  }): Promise<void> {
    await appendRunEvent(this.#sql, {
      run_id: input.run_id,
      attempt_id: input.attempt_id,
      event_type: "sandbox.created",
      occurred_at: input.occurred_at,
      data: {
        sandbox_id: input.sandbox_id,
        world_id: input.world_id,
        snapshot_hash: input.snapshot_hash,
      },
    });
  }

  async recordSandboxCollection(input: {
    readonly run_id: string;
    readonly attempt_id: string;
    readonly sandbox_id: string;
    readonly world_id: string;
    readonly snapshot_hash: string;
    readonly collection: SandboxCollectionInput;
    readonly occurred_at: string;
  }): Promise<void> {
    const { collection } = input;
    await this.#sql.begin(async (tx) => {
      await tx`SELECT run_id FROM task_runs WHERE run_id = ${input.run_id} FOR UPDATE`;
      await tx`
        INSERT INTO attempt_sandbox_outcomes (
          attempt_id, run_id, sandbox_id, world_id, snapshot_hash, business_state, resources, collected_at
        ) VALUES (
          ${input.attempt_id}, ${input.run_id}, ${input.sandbox_id}, ${input.world_id},
          ${input.snapshot_hash}, ${tx.json(collection.business_state as JSONValue)},
          ${tx.json(collection.resources as unknown as JSONValue)}, ${input.occurred_at}
        )`;

      const [indexRow] = await tx<{ next_index: number }[]>`
        SELECT COALESCE(MAX(deliverable_index) + 1, 0)::int AS next_index
        FROM attempt_deliverables WHERE attempt_id = ${input.attempt_id}`;
      const baseIndex = indexRow?.next_index ?? 0;
      const deliverables = collection.deliverables.map((item, index) => ({
        deliverable_id: derivedId("del", `${input.attempt_id}:sandbox:${index}`),
        deliverable_index: baseIndex + index,
        name: item.name,
        media_type: item.media_type,
        content: item.content,
        source_path: item.source_path,
        content_sha256: `sha256:${createHash("sha256").update(item.content, "utf8").digest("hex")}`,
      }));
      for (const deliverable of deliverables) {
        await tx`
          INSERT INTO attempt_deliverables (
            deliverable_id, run_id, attempt_id, model_call_id, deliverable_index, name, media_type,
            content, content_sha256, source, source_path, formality, notice, created_at
          ) VALUES (
            ${deliverable.deliverable_id}, ${input.run_id}, ${input.attempt_id}, ${null}, ${deliverable.deliverable_index},
            ${deliverable.name}, ${deliverable.media_type}, ${deliverable.content}, ${deliverable.content_sha256},
            'sandbox', ${deliverable.source_path}, 'informal', ${INFORMAL_DELIVERABLE_NOTICE}, ${input.occurred_at}
          )`;
      }
      for (const deliverable of deliverables) {
        await appendRunEvent(tx, {
          run_id: input.run_id,
          attempt_id: input.attempt_id,
          event_type: "deliverable.recorded",
          occurred_at: input.occurred_at,
          data: {
            deliverable_id: deliverable.deliverable_id,
            attempt_id: input.attempt_id,
            model_call_id: null,
            name: deliverable.name,
            source: "sandbox",
            source_path: deliverable.source_path,
            content_sha256: deliverable.content_sha256,
          },
        });
      }
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: "sandbox.collected",
        occurred_at: input.occurred_at,
        data: {
          sandbox_id: input.sandbox_id,
          world_id: input.world_id,
          snapshot_hash: input.snapshot_hash,
          deliverable_count: deliverables.length,
          resources: collection.resources,
        },
      });
    });
  }

  async appendRunEvent(
    db: Sql | TransactionSql,
    event: {
      readonly run_id: string;
      readonly attempt_id: string | null;
      readonly event_type: string;
      readonly occurred_at: string;
      readonly data: Record<string, unknown>;
    },
  ): Promise<void> {
    await appendRunEvent(db, event);
  }

  async finishExecution(input: {
    readonly run_id: string;
    readonly attempt_id: string;
    readonly execution_status: "succeeded" | "failed";
    readonly validity_status: ValidityStatus;
    readonly stop_reason: string;
    readonly failure: FailureView | null;
    readonly reported_version_fingerprint: string | null;
    readonly finished_at: string;
  }): Promise<void> {
    await this.#sql.begin(async (tx) => {
      await tx`
        UPDATE attempts
        SET execution_status = ${input.execution_status},
            stop_reason = ${input.stop_reason},
            failure = ${input.failure === null ? null : tx.json(input.failure as unknown as JSONValue)},
            reported_version_fingerprint = COALESCE(${input.reported_version_fingerprint}, reported_version_fingerprint),
            finished_at = ${input.finished_at}
        WHERE run_id = ${input.run_id} AND attempt_id = ${input.attempt_id}`;
      await tx`
        UPDATE task_runs
        SET execution_status = ${input.execution_status},
            validity_status = ${input.validity_status},
            scoring_status = 'pending',
            stop_reason = ${input.stop_reason},
            failure = ${input.failure === null ? null : tx.json(input.failure as unknown as JSONValue)},
            finished_at = ${input.finished_at}
        WHERE run_id = ${input.run_id}`;
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: input.attempt_id,
        event_type: "attempt.finished",
        occurred_at: input.finished_at,
        data: {
          attempt_id: input.attempt_id,
          execution_status: input.execution_status,
          stop_reason: input.stop_reason,
        },
      });
      const [currentRun] = await tx<{ cost_status: CostStatus }[]>`
        SELECT cost_status FROM task_runs WHERE run_id = ${input.run_id}`;
      await appendRunEvent(tx, {
        run_id: input.run_id,
        attempt_id: null,
        event_type: "run.finished",
        occurred_at: input.finished_at,
        data: {
          run_id: input.run_id,
          execution_status: input.execution_status,
          validity_status: input.validity_status,
          scoring_status: "pending",
          cost_status: currentRun?.cost_status ?? "pending_aggregation",
          stop_reason: input.stop_reason,
        },
      });
    });
  }
}

export async function appendRunEvent(
  db: Executor,
  event: {
    readonly run_id: string;
    readonly attempt_id: string | null;
    readonly event_type: string;
    readonly occurred_at: string;
    readonly data: Record<string, unknown>;
  },
): Promise<void> {
  await db`SELECT run_id FROM task_runs WHERE run_id = ${event.run_id} FOR UPDATE`;
  const [row] = await db<{ max_seq: number }[]>`
    SELECT COALESCE(MAX(sequence), 0)::int AS max_seq FROM run_events WHERE run_id = ${event.run_id}`;
  const sequence = (row?.max_seq ?? 0) + 1;
  await db`
    INSERT INTO run_events (run_id, sequence, attempt_id, event_type, occurred_at, data)
    VALUES (${event.run_id}, ${sequence}, ${event.attempt_id}, ${event.event_type}, ${event.occurred_at}, ${db.json(event.data as JSONValue)})`;
}

function modelCallErrorJson(error: NonNullable<ModelCallRecordInput["error"]>): JSONValue {
  return {
    failure_class: error.failure_class,
    message: error.message,
    provider_request_id: error.provider_request_id,
  } as unknown as JSONValue;
}

export function derivedId(prefix: string, seed: string): string {
  return `${prefix}_${createHash("sha256").update(seed, "utf8").digest("hex").slice(0, 32)}`;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
