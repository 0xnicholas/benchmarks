import Ajv2020 from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv/dist/2020.js";
import runEvidenceSchema from "../../contracts/evidence/v1/run-evidence-manifest.schema.json";
import { canonicalJson } from "../evaluation-definition/manifest/content-hash";
import type { EvaluationManifest, PriceSnapshot } from "../evaluation-definition/manifest/types";
import { priceModelUsage, priceToolUsage, summarizeUsageCosts } from "../cost-ledger/pricing";
import type { UsageEventView } from "../cost-ledger/types";
import type { CostStatus } from "../cost-ledger/types";
import { blindCandidateId } from "../execution-orchestration/run/blinding";
import type {
  DeliverableView,
  FailureView,
  RunDetailView,
} from "../execution-orchestration/run/postgres-run-store";
import { type ArtifactStore, sha256OfBytes } from "./artifact-store";

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

type TraceRecordType = "model_call" | "tool_call" | "resource_record";

export interface ArtifactPointer {
  readonly sha256: string;
  readonly size_bytes: number;
}

export interface DeliverableRef {
  readonly deliverable_id: string;
  readonly sha256: string;
}

export interface SealedDeliverable {
  readonly deliverable_id: string;
  readonly attempt_id: string;
  readonly name: string;
  readonly media_type: string;
  readonly source: "model_response" | "sandbox";
  readonly source_path: string | null;
  readonly formality: "informal";
  readonly notice: string;
  readonly content: ArtifactPointer;
}

export interface SealedAttempt {
  readonly attempt_id: string;
  readonly attempt_number: number;
  readonly execution_status: "succeeded" | "failed";
  readonly stop_reason: string | null;
  readonly failure: FailureView | null;
  readonly started_at: string;
  readonly finished_at: string | null;
  readonly adapter: {
    readonly kind: string;
    readonly adapter_version: string;
    readonly expected_version_fingerprint: string;
    readonly reported_version_fingerprint: string | null;
  };
  readonly model_calls: readonly {
    readonly model_call_id: string;
    readonly turn_number: number;
    readonly sha256: string;
  }[];
  readonly tool_calls: readonly {
    readonly tool_call_id: string;
    readonly sequence: number;
    readonly sha256: string;
  }[];
  readonly resources: { readonly sha256: string } | null;
  readonly deliverables: readonly DeliverableRef[];
}

export interface RunEvidenceManifest {
  readonly schema_version: 1;
  readonly kind: "praxis.run-evidence";
  readonly run_id: string;
  readonly formality: "formal" | "informal";
  readonly notice: string;
  readonly disclosure_level: EvaluationManifest["disclosure_level"];
  readonly public_code: string;
  readonly blinded_candidate_id: string;
  readonly manifest: {
    readonly manifest_id: string;
    readonly manifest_version: string;
    readonly content_hash: string;
  };
  readonly plan_id: string;
  readonly sealed_at: string;
  readonly scoring: {
    readonly status: "pending";
    readonly input: {
      readonly run_id: string;
      readonly events_sha256: string;
      readonly trace_sha256: string;
      readonly deliverables: readonly DeliverableRef[];
    };
  };
  readonly cost: {
    readonly status: CostStatus;
    readonly price_snapshot: {
      readonly price_snapshot_id: string;
      readonly version: string;
      readonly content_hash: string;
    };
    readonly currency: string;
    readonly standardized_cost_usd: number | null;
    readonly priced_subtotal_usd: number;
    readonly usage_events: ArtifactPointer & {
      readonly count: number;
      readonly entries: readonly { readonly usage_event_id: string; readonly sha256: string }[];
    };
    readonly attempts: readonly {
      readonly attempt_id: string;
      readonly status: CostStatus;
      readonly standardized_cost_usd: number | null;
      readonly priced_subtotal_usd: number;
    }[];
  };
  readonly attempts: readonly SealedAttempt[];
  readonly deliverables: readonly SealedDeliverable[];
  readonly events: ArtifactPointer & {
    readonly count: number;
    readonly entries: readonly { readonly sequence: number; readonly sha256: string }[];
  };
  readonly trace: ArtifactPointer & {
    readonly count: number;
    readonly entries: readonly {
      readonly index: number;
      readonly record_type: TraceRecordType;
      readonly attempt_id: string | null;
      readonly sha256: string;
    }[];
  };
}

export interface SealRecord {
  readonly run_id: string;
  readonly schema_version: number;
  readonly manifest_sha256: string;
  readonly events_sha256: string;
  readonly trace_sha256: string;
  readonly sealed_at: string;
}

export type VerificationIssueCode =
  | "ARTIFACT_MISSING"
  | "ARTIFACT_HASH_MISMATCH"
  | "MANIFEST_INVALID"
  | "RUN_MISMATCH"
  | "DISCLOSURE_LEVEL_MISMATCH"
  | "MANIFEST_HASH_MISMATCH"
  | "PRICE_SNAPSHOT_MISMATCH"
  | "COST_MISMATCH"
  | "USAGE_EVENT_SET_MISMATCH"
  | "SEAL_POINTER_MISMATCH"
  | "RUN_IDENTITY_MISMATCH"
  | "RUN_STATUS_MISMATCH"
  | "ATTEMPT_SET_MISMATCH"
  | "ATTEMPT_STATE_MISMATCH"
  | "DELIVERABLE_SET_MISMATCH"
  | "CALL_SET_MISMATCH"
  | "EVENT_COUNT_MISMATCH"
  | "EVENT_MISSING"
  | "EVENT_HASH_MISMATCH"
  | "EVENT_MISMATCH"
  | "EVENT_UNEXPECTED"
  | "SEAL_EVENT_MISSING"
  | "TRACE_COUNT_MISMATCH"
  | "TRACE_ENTRY_MISMATCH"
  | "TRACE_REFERENCE_MISMATCH"
  | "DELIVERABLE_REFERENCE_MISMATCH";

export interface VerificationIssue {
  readonly code: VerificationIssueCode;
  readonly target: string;
  readonly message: string;
  readonly deliverable_id?: string;
  readonly sequence?: number;
  readonly expected_sha256?: string;
  readonly actual_sha256?: string;
}

export class EvidenceSealError extends Error {}

const validateManifestSchema: ValidateFunction<RunEvidenceManifest> = new Ajv2020({
  strict: true,
  allErrors: true,
  ownProperties: true,
}).compile(runEvidenceSchema);

export async function buildRunEvidence(input: {
  readonly detail: RunDetailView;
  readonly disclosureLevel: EvaluationManifest["disclosure_level"];
  readonly sealedAt: string;
  readonly store: ArtifactStore;
}): Promise<{ manifest: RunEvidenceManifest; manifestSha256: string }> {
  const { detail, store } = input;
  const deliverables: SealedDeliverable[] = [];
  const deliverablesByAttempt = new Map<string, DeliverableRef[]>();

  for (const attempt of detail.attempts) {
    const refs: DeliverableRef[] = [];
    for (const deliverable of attempt.deliverables) {
      const bytes = utf8(deliverable.content);
      const info = await store.put(bytes);
      if (info.sha256 !== deliverable.content_sha256) {
        throw new EvidenceSealError(
          `deliverable ${deliverable.deliverable_id} content hash does not match its stored bytes`,
        );
      }
      deliverables.push(toSealedDeliverable(deliverable, info));
      refs.push({ deliverable_id: deliverable.deliverable_id, sha256: info.sha256 });
    }
    deliverablesByAttempt.set(attempt.attempt_id, refs);
  }

  const traceLines: string[] = [];
  const traceEntries: {
    index: number;
    record_type: TraceRecordType;
    attempt_id: string | null;
    sha256: string;
  }[] = [];
  const pushTrace = (
    attemptId: string | null,
    recordType: TraceRecordType,
    record: object,
  ): string => {
    const line = canonicalJson(record);
    const hash = sha256OfBytes(utf8(line));
    traceEntries.push({
      index: traceLines.length,
      record_type: recordType,
      attempt_id: attemptId,
      sha256: hash,
    });
    traceLines.push(line);
    return hash;
  };

  const attempts: SealedAttempt[] = [];
  for (const attempt of detail.attempts) {
    const executionStatus = attempt.execution_status;
    if (executionStatus === "running") {
      throw new EvidenceSealError(`attempt ${attempt.attempt_id} is still running`);
    }
    const modelCalls: { model_call_id: string; turn_number: number; sha256: string }[] = [];
    const toolCalls: { tool_call_id: string; sequence: number; sha256: string }[] = [];
    let resources: { sha256: string } | null = null;
    const turnNumbers = [
      ...new Set([
        ...attempt.model_calls.map((call) => call.turn_number),
        ...attempt.tool_calls.map((call) => call.turn_number),
      ]),
    ].sort((a, b) => a - b);

    for (const turn of turnNumbers) {
      for (const call of attempt.model_calls
        .filter((item) => item.turn_number === turn)
        .sort((a, b) => a.turn_number - b.turn_number)) {
        const sha256 = pushTrace(attempt.attempt_id, "model_call", {
          record_type: "model_call",
          attempt_id: attempt.attempt_id,
          model_call: call,
        });
        modelCalls.push({ model_call_id: call.model_call_id, turn_number: turn, sha256 });
      }
      for (const call of attempt.tool_calls
        .filter((item) => item.turn_number === turn)
        .sort((a, b) => a.sequence - b.sequence)) {
        const artifactRefs = [];
        for (const artifact of call.artifacts) {
          const info = await store.put(utf8(artifact.content));
          if (info.sha256 !== artifact.content_sha256) {
            throw new EvidenceSealError(
              `tool artifact ${artifact.name} content hash does not match its stored bytes`,
            );
          }
          artifactRefs.push({
            name: artifact.name,
            media_type: artifact.media_type,
            sha256: info.sha256,
            size_bytes: info.size_bytes,
          });
        }
        const { artifacts: _omitted, ...rest } = call;
        const sha256 = pushTrace(attempt.attempt_id, "tool_call", {
          record_type: "tool_call",
          attempt_id: attempt.attempt_id,
          tool_call: { ...rest, artifacts: artifactRefs },
        });
        toolCalls.push({ tool_call_id: call.tool_call_id, sequence: call.sequence, sha256 });
      }
    }

    if (attempt.sandbox !== null) {
      const sha256 = pushTrace(attempt.attempt_id, "resource_record", {
        record_type: "resource_record",
        attempt_id: attempt.attempt_id,
        sandbox: attempt.sandbox,
      });
      resources = { sha256 };
    }

    attempts.push({
      attempt_id: attempt.attempt_id,
      attempt_number: attempt.attempt_number,
      execution_status: executionStatus,
      stop_reason: attempt.stop_reason,
      failure: attempt.failure,
      started_at: attempt.started_at,
      finished_at: attempt.finished_at,
      adapter: attempt.adapter,
      model_calls: modelCalls,
      tool_calls: toolCalls,
      resources,
      deliverables: deliverablesByAttempt.get(attempt.attempt_id) ?? [],
    });
  }

  const traceInfo = await store.put(jsonlBytes(traceLines));
  const eventLines = detail.events.map((event) => canonicalJson(event));
  const eventEntries = detail.events.map((event, index) => ({
    sequence: event.sequence,
    sha256: sha256OfBytes(utf8(eventLines[index]!)),
  }));
  const eventsInfo = await store.put(jsonlBytes(eventLines));

  const allUsageEvents = detail.attempts.flatMap((attempt) => attempt.usage_events);
  const usageEventLines = allUsageEvents.map((event) => canonicalJson(event));
  const usageEventsInfo = await store.put(jsonlBytes(usageEventLines));
  const usageEventEntries = allUsageEvents.map((event, index) => ({
    usage_event_id: event.usage_event_id,
    sha256: sha256OfBytes(utf8(usageEventLines[index]!)),
  }));

  const manifest: RunEvidenceManifest = {
    schema_version: 1,
    kind: "praxis.run-evidence",
    run_id: detail.run.run_id,
    formality: detail.run.formality,
    notice: detail.run.notice,
    disclosure_level: input.disclosureLevel,
    public_code: detail.run.public_code,
    blinded_candidate_id: detail.run.blinded_candidate_id,
    manifest: detail.run.manifest,
    plan_id: detail.run.plan_id,
    sealed_at: input.sealedAt,
    scoring: {
      status: "pending",
      input: {
        run_id: detail.run.run_id,
        events_sha256: eventsInfo.sha256,
        trace_sha256: traceInfo.sha256,
        deliverables: deliverables.map((item) => ({
          deliverable_id: item.deliverable_id,
          sha256: item.content.sha256,
        })),
      },
    },
    cost: {
      status: detail.run.cost_status,
      price_snapshot: detail.run.price_snapshot,
      currency: detail.run.cost.currency,
      standardized_cost_usd: detail.run.cost.standardized_cost_usd,
      priced_subtotal_usd: detail.run.cost.priced_subtotal_usd,
      usage_events: {
        sha256: usageEventsInfo.sha256,
        size_bytes: usageEventsInfo.size_bytes,
        count: usageEventLines.length,
        entries: usageEventEntries,
      },
      attempts: detail.attempts.map((attempt) => ({
        attempt_id: attempt.attempt_id,
        status: attempt.cost_status,
        standardized_cost_usd: attempt.cost.standardized_cost_usd,
        priced_subtotal_usd: attempt.cost.priced_subtotal_usd,
      })),
    },
    attempts,
    deliverables,
    events: { ...eventsInfo, count: eventLines.length, entries: eventEntries },
    trace: { ...traceInfo, count: traceLines.length, entries: traceEntries },
  };

  const manifestBytes = utf8(canonicalJson(manifest));
  const stored = await store.put(manifestBytes);
  return { manifest, manifestSha256: stored.sha256 };
}

export async function verifyRunEvidence(input: {
  readonly detail: RunDetailView;
  readonly seal: SealRecord;
  readonly manifestBytes: Uint8Array | undefined;
  readonly disclosureLevel: EvaluationManifest["disclosure_level"] | undefined;
  readonly manifestContentHash: string | undefined;
  readonly priceSnapshotContentHash: string | undefined;
  readonly priceSnapshot?: PriceSnapshot;
  readonly store: ArtifactStore;
}): Promise<VerificationIssue[]> {
  const { detail, seal, store } = input;
  const issues: VerificationIssue[] = [];

  if (input.manifestBytes === undefined) {
    issues.push({
      code: "ARTIFACT_MISSING",
      target: "manifest",
      message: `sealed manifest artifact ${seal.manifest_sha256} is missing from artifact store`,
    });
    return issues;
  }

  const actualManifestSha = sha256OfBytes(input.manifestBytes);
  if (actualManifestSha !== seal.manifest_sha256) {
    issues.push({
      code: "ARTIFACT_HASH_MISMATCH",
      target: "manifest",
      expected_sha256: seal.manifest_sha256,
      actual_sha256: actualManifestSha,
      message: `sealed manifest bytes hash to ${actualManifestSha}, expected ${seal.manifest_sha256}`,
    });
    return issues;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(input.manifestBytes));
  } catch (error) {
    issues.push({
      code: "MANIFEST_INVALID",
      target: "manifest",
      message: `sealed manifest is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    });
    return issues;
  }
  if (!validateManifestSchema(parsed)) {
    issues.push({
      code: "MANIFEST_INVALID",
      target: "manifest",
      message: `sealed manifest failed schema validation: ${JSON.stringify(validateManifestSchema.errors)}`,
    });
    return issues;
  }

  const manifest = parsed;
  if (manifest.run_id !== detail.run.run_id || manifest.run_id !== seal.run_id) {
    issues.push({
      code: "RUN_MISMATCH",
      target: "manifest",
      message: `manifest belongs to run ${manifest.run_id}, not ${detail.run.run_id}`,
    });
  }

  if (manifest.disclosure_level !== input.disclosureLevel) {
    issues.push({
      code: "DISCLOSURE_LEVEL_MISMATCH",
      target: "manifest.disclosure_level",
      message: `sealed disclosure_level ${manifest.disclosure_level} differs from frozen manifest ${String(input.disclosureLevel)}`,
    });
  }
  if (
    input.manifestContentHash !== undefined &&
    manifest.manifest.content_hash !== input.manifestContentHash
  ) {
    issues.push({
      code: "MANIFEST_HASH_MISMATCH",
      target: "manifest.manifest",
      message: `evaluation manifest content hash ${manifest.manifest.content_hash} differs from registered ${input.manifestContentHash}`,
    });
  }
  if (
    input.priceSnapshotContentHash !== undefined &&
    manifest.cost.price_snapshot.content_hash !== input.priceSnapshotContentHash
  ) {
    issues.push({
      code: "PRICE_SNAPSHOT_MISMATCH",
      target: "cost.price_snapshot",
      message: `sealed price snapshot ${manifest.cost.price_snapshot.content_hash} differs from frozen manifest ${input.priceSnapshotContentHash}`,
    });
  }
  if (
    seal.schema_version !== 1 ||
    seal.events_sha256 !== manifest.events.sha256 ||
    seal.trace_sha256 !== manifest.trace.sha256 ||
    seal.sealed_at !== manifest.sealed_at
  ) {
    issues.push({
      code: "SEAL_POINTER_MISMATCH",
      target: "run_evidence_seals",
      message: "database seal row pointers or timestamp do not match the sealed manifest",
    });
  }

  const expectedBlinded = blindCandidateId(
    detail.run.manifest.content_hash,
    detail.run.candidate_id,
  );
  if (
    manifest.public_code !== detail.run.public_code ||
    manifest.blinded_candidate_id !== detail.run.blinded_candidate_id ||
    detail.run.blinded_candidate_id !== expectedBlinded ||
    manifest.scoring.input.run_id !== detail.run.run_id
  ) {
    issues.push({
      code: "RUN_IDENTITY_MISMATCH",
      target: "run",
      message: "public task code or blinded candidate identity does not match the run record",
    });
  }
  if (
    manifest.formality !== detail.run.formality ||
    manifest.notice.length === 0 ||
    detail.run.scoring_status !== "pending" ||
    manifest.scoring.status !== "pending"
  ) {
    issues.push({
      code: "RUN_STATUS_MISMATCH",
      target: "run",
      message: `run statuses/formality inconsistent with sealed pending scoring input (db scoring=${detail.run.scoring_status}, execution=${detail.run.execution_status})`,
    });
  }

  verifyDatabaseMirrors(detail, manifest, issues);
  await verifyCostEvidence(detail, manifest, input.priceSnapshot, store, issues);
  await verifyEvents(detail, manifest, seal.manifest_sha256, store, issues);
  await verifyTrace(manifest, store, issues);
  await verifyDeliverables(manifest, store, issues);

  return issues;
}

function verifyDatabaseMirrors(
  detail: RunDetailView,
  manifest: RunEvidenceManifest,
  issues: VerificationIssue[],
): void {
  const dbAttemptsById = new Map(detail.attempts.map((attempt) => [attempt.attempt_id, attempt]));
  const dbAttemptIds = [...dbAttemptsById.keys()].sort();
  const manifestAttemptIds = manifest.attempts.map((attempt) => attempt.attempt_id).sort();
  if (canonicalJson(dbAttemptIds) !== canonicalJson(manifestAttemptIds)) {
    issues.push({
      code: "ATTEMPT_SET_MISMATCH",
      target: "attempts",
      message: `sealed attempts [${manifestAttemptIds.join(", ")}] differ from run attempts [${dbAttemptIds.join(", ")}]`,
    });
  }

  for (const attempt of manifest.attempts) {
    const dbAttempt = dbAttemptsById.get(attempt.attempt_id);
    if (dbAttempt === undefined) continue;
    if (
      dbAttempt.execution_status !== attempt.execution_status ||
      dbAttempt.stop_reason !== attempt.stop_reason
    ) {
      issues.push({
        code: "ATTEMPT_STATE_MISMATCH",
        target: attempt.attempt_id,
        message: `attempt ${attempt.attempt_id} database state (${dbAttempt.execution_status}/${dbAttempt.stop_reason}) differs from sealed state (${attempt.execution_status}/${attempt.stop_reason})`,
      });
    }
    const dbModelIds = dbAttempt.model_calls
      .map((call) => call.model_call_id)
      .sort()
      .join(",");
    const manifestModelIds = attempt.model_calls
      .map((call) => call.model_call_id)
      .sort()
      .join(",");
    const dbToolIds = dbAttempt.tool_calls
      .map((call) => call.tool_call_id)
      .sort()
      .join(",");
    const manifestToolIds = attempt.tool_calls
      .map((call) => call.tool_call_id)
      .sort()
      .join(",");
    if (dbModelIds !== manifestModelIds || dbToolIds !== manifestToolIds) {
      issues.push({
        code: "CALL_SET_MISMATCH",
        target: attempt.attempt_id,
        message: `attempt ${attempt.attempt_id} database model/tool call sets differ from sealed manifest`,
      });
    }
  }

  const dbDeliverableRefs = detail.attempts
    .flatMap((attempt) =>
      attempt.deliverables.map((item) => ({
        deliverable_id: item.deliverable_id,
        attempt_id: item.attempt_id,
        sha256: item.content_sha256,
      })),
    )
    .sort((a, b) => a.deliverable_id.localeCompare(b.deliverable_id));
  const sealedDeliverableRefs = manifest.deliverables
    .map((item) => ({
      deliverable_id: item.deliverable_id,
      attempt_id: item.attempt_id,
      sha256: item.content.sha256,
    }))
    .sort((a, b) => a.deliverable_id.localeCompare(b.deliverable_id));
  if (canonicalJson(dbDeliverableRefs) !== canonicalJson(sealedDeliverableRefs)) {
    issues.push({
      code: "DELIVERABLE_SET_MISMATCH",
      target: "deliverables",
      message: "database deliverable set does not match sealed manifest deliverables",
    });
  }
}

async function verifyCostEvidence(
  detail: RunDetailView,
  manifest: RunEvidenceManifest,
  priceSnapshot: PriceSnapshot | undefined,
  store: ArtifactStore,
  issues: VerificationIssue[],
): Promise<void> {
  const runCost = detail.run.cost;
  if (
    manifest.cost.status !== detail.run.cost_status ||
    manifest.cost.standardized_cost_usd !== runCost.standardized_cost_usd ||
    manifest.cost.priced_subtotal_usd !== runCost.priced_subtotal_usd ||
    manifest.cost.currency !== runCost.currency
  ) {
    issues.push({
      code: "COST_MISMATCH",
      target: "cost",
      message: `sealed cost status/totals (status=${manifest.cost.status}, cost=${String(manifest.cost.standardized_cost_usd)}) differ from database run cost state (status=${detail.run.cost_status}, cost=${String(runCost.standardized_cost_usd)})`,
    });
  }

  const dbAttemptCosts = detail.attempts
    .map((attempt) => ({
      attempt_id: attempt.attempt_id,
      status: attempt.cost_status,
      standardized_cost_usd: attempt.cost.standardized_cost_usd,
      priced_subtotal_usd: attempt.cost.priced_subtotal_usd,
    }))
    .sort((a, b) => a.attempt_id.localeCompare(b.attempt_id));
  const sealedAttemptCosts = [...manifest.cost.attempts].sort((a, b) =>
    a.attempt_id.localeCompare(b.attempt_id),
  );
  if (canonicalJson(dbAttemptCosts) !== canonicalJson(sealedAttemptCosts)) {
    issues.push({
      code: "COST_MISMATCH",
      target: "cost.attempts",
      message: "sealed per-attempt cost summaries differ from database attempt cost state",
    });
  }

  const bytes = await fetchVerifiedArtifact(
    store,
    manifest.cost.usage_events,
    "cost_usage_events",
    issues,
  );
  const dbUsageEvents = detail.attempts.flatMap((attempt) => attempt.usage_events);
  const dbUsageById = new Map(dbUsageEvents.map((event) => [event.usage_event_id, event]));
  const expectedUsageIds = new Set(dbUsageEvents.map((event) => event.usage_event_id));

  if (bytes === undefined) return;
  const lines = verifyJsonlLines(
    bytes,
    manifest.cost.usage_events.count,
    manifest.cost.usage_events.entries,
    "cost_usage_events",
    "COST_MISMATCH",
    "COST_MISMATCH",
    issues,
  );

  const seenUsageIds = new Set<string>();
  const matchedDbEvents: UsageEventView[] = [];
  lines.forEach((line, index) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      issues.push({
        code: "COST_MISMATCH",
        target: "cost_usage_events",
        message: `usage event line ${index} is not valid JSON`,
      });
      return;
    }
    if (!isRecord(parsed) || typeof parsed.usage_event_id !== "string") {
      issues.push({
        code: "COST_MISMATCH",
        target: "cost_usage_events",
        message: `usage event line ${index} lacks a usage_event_id`,
      });
      return;
    }
    const usageId = parsed.usage_event_id;
    seenUsageIds.add(usageId);
    const entry = manifest.cost.usage_events.entries[index];
    if (entry !== undefined && entry.usage_event_id !== usageId) {
      issues.push({
        code: "COST_MISMATCH",
        target: `cost_usage_events:${usageId}`,
        message: `usage event line ${index} id ${usageId} differs from manifest entry ${entry.usage_event_id}`,
      });
    }
    const dbEvent = dbUsageById.get(usageId);
    if (dbEvent === undefined || canonicalJson(dbEvent) !== line) {
      issues.push({
        code: "USAGE_EVENT_SET_MISMATCH",
        target: `cost_usage_events:${usageId}`,
        message: `sealed usage event ${usageId} differs from or is absent in the database cost ledger`,
      });
    } else {
      matchedDbEvents.push(dbEvent);
    }

    if (priceSnapshot !== undefined) {
      verifyRecomputedUsageEvent(parsed, usageId, detail.run.candidate_id, priceSnapshot, issues);
    }
  });

  for (const expectedId of expectedUsageIds) {
    if (!seenUsageIds.has(expectedId)) {
      issues.push({
        code: "USAGE_EVENT_SET_MISMATCH",
        target: `cost_usage_events:${expectedId}`,
        message: `database usage event ${expectedId} is missing from sealed cost usage events`,
      });
    }
  }

  verifySealedCostAggregates(detail, manifest, matchedDbEvents, issues);
}

function verifySealedCostAggregates(
  detail: RunDetailView,
  manifest: RunEvidenceManifest,
  usageEvents: readonly UsageEventView[],
  issues: VerificationIssue[],
): void {
  const runFaulted = detail.events.some((event) => event.event_type === "cost.unavailable");
  if (!runFaulted && manifest.cost.status !== "pending_aggregation") {
    const expected = summarizeUsageCosts(usageEvents, {
      terminal: true,
      currency: manifest.cost.currency,
    });
    if (
      expected.status !== manifest.cost.status ||
      expected.standardized_cost_usd !== manifest.cost.standardized_cost_usd
    ) {
      issues.push({
        code: "COST_MISMATCH",
        target: "cost",
        message: `sealed cost summary (status=${manifest.cost.status}, cost=${String(manifest.cost.standardized_cost_usd)}) does not match aggregation of sealed usage events (status=${expected.status}, cost=${String(expected.standardized_cost_usd)})`,
      });
    }
  }

  for (const sealedAttempt of manifest.cost.attempts) {
    const attemptFaulted = detail.events.some(
      (event) =>
        event.event_type === "cost.unavailable" && event.attempt_id === sealedAttempt.attempt_id,
    );
    if (attemptFaulted || sealedAttempt.status === "pending_aggregation") continue;
    const expected = summarizeUsageCosts(
      usageEvents.filter((event) => event.attempt_id === sealedAttempt.attempt_id),
      { terminal: true, currency: manifest.cost.currency },
    );
    if (
      expected.status !== sealedAttempt.status ||
      expected.standardized_cost_usd !== sealedAttempt.standardized_cost_usd
    ) {
      issues.push({
        code: "COST_MISMATCH",
        target: `cost.attempts:${sealedAttempt.attempt_id}`,
        message: `sealed attempt cost summary (${sealedAttempt.attempt_id}) does not match its sealed usage events`,
      });
    }
  }
}

function verifyRecomputedUsageEvent(
  event: Record<string, unknown>,
  usageId: string,
  candidateId: string,
  priceSnapshot: PriceSnapshot,
  issues: VerificationIssue[],
): void {
  const modelId = typeof event.model_id === "string" ? event.model_id : "";
  const toolName = typeof event.tool_name === "string" ? event.tool_name : "";
  const toolVersion = typeof event.tool_version === "string" ? event.tool_version : "";
  const pricing =
    event.call_kind === "model"
      ? priceModelUsage({
          rawUsage: event.raw_usage,
          modelId,
          candidateId,
          priceSnapshot,
        })
      : priceToolUsage({
          rawUsage: event.raw_usage,
          toolName,
          toolVersion,
          callStatus: typeof event.call_status === "string" ? event.call_status : undefined,
          priceSnapshot,
        });
  if (
    pricing.cost_status !== event.cost_status ||
    pricing.standardized_cost_usd !== event.standardized_cost_usd ||
    pricing.input_tokens !== event.input_tokens ||
    pricing.output_tokens !== event.output_tokens
  ) {
    issues.push({
      code: "COST_MISMATCH",
      target: `cost_usage_events:${usageId}`,
      message: `usage event ${usageId} cost does not recompute from raw usage and frozen price snapshot ${priceSnapshot.content_hash}`,
    });
  }
}

async function verifyEvents(
  detail: RunDetailView,
  manifest: RunEvidenceManifest,
  manifestSha256: string,
  store: ArtifactStore,
  issues: VerificationIssue[],
): Promise<void> {
  const bytes = await fetchVerifiedArtifact(store, manifest.events, "events", issues);
  if (bytes !== undefined) {
    verifyJsonlLines(
      bytes,
      manifest.events.count,
      manifest.events.entries,
      "events",
      "EVENT_COUNT_MISMATCH",
      "EVENT_HASH_MISMATCH",
      issues,
    );
  }

  const dbBySequence = new Map(detail.events.map((event) => [event.sequence, event]));
  const expectedSequences = new Set<number>();
  let maxExpected = 0;
  for (const entry of manifest.events.entries) {
    expectedSequences.add(entry.sequence);
    maxExpected = Math.max(maxExpected, entry.sequence);
    const dbEvent = dbBySequence.get(entry.sequence);
    if (dbEvent === undefined) {
      issues.push({
        code: "EVENT_MISSING",
        target: "database_event",
        sequence: entry.sequence,
        message: `run event sequence ${entry.sequence} recorded in the manifest is missing from the database event stream`,
      });
    } else {
      const dbHash = sha256OfBytes(utf8(canonicalJson(dbEvent)));
      if (dbHash !== entry.sha256) {
        issues.push({
          code: "EVENT_MISMATCH",
          target: "database_event",
          sequence: entry.sequence,
          message: `database event sequence ${entry.sequence} differs from sealed event hash`,
        });
      }
    }
  }

  for (const dbEvent of detail.events) {
    if (expectedSequences.has(dbEvent.sequence)) continue;
    const isSealEvent =
      dbEvent.sequence > maxExpected &&
      dbEvent.event_type === "run.sealed" &&
      dbEvent.data.manifest_sha256 === manifestSha256;
    if (!isSealEvent) {
      issues.push({
        code: "EVENT_UNEXPECTED",
        target: "database_event",
        sequence: dbEvent.sequence,
        message: `database contains unsealed or mismatched event sequence ${dbEvent.sequence} (${dbEvent.event_type})`,
      });
    }
  }

  const sealEvents = detail.events.filter(
    (event) => event.event_type === "run.sealed" && event.data.manifest_sha256 === manifestSha256,
  );
  if (sealEvents.length !== 1) {
    issues.push({
      code: "SEAL_EVENT_MISSING",
      target: "database_event",
      message: `expected exactly one run.sealed event referencing ${manifestSha256}, found ${sealEvents.length}`,
    });
  }
}

async function verifyTrace(
  manifest: RunEvidenceManifest,
  store: ArtifactStore,
  issues: VerificationIssue[],
): Promise<void> {
  const bytes = await fetchVerifiedArtifact(store, manifest.trace, "trace", issues);
  if (bytes === undefined) return;

  const lines = verifyJsonlLines(
    bytes,
    manifest.trace.count,
    manifest.trace.entries,
    "trace",
    "TRACE_COUNT_MISMATCH",
    "TRACE_ENTRY_MISMATCH",
    issues,
  );

  const byHash = new Map<string, Record<string, unknown>>();
  const referencedHashes = new Set<string>();
  for (let index = 0; index < manifest.trace.entries.length; index += 1) {
    const entry = manifest.trace.entries[index]!;
    const line = lines[index];
    if (line === undefined) continue;
    try {
      const record = JSON.parse(line) as Record<string, unknown>;
      byHash.set(entry.sha256, record);
    } catch {
      issues.push({
        code: "TRACE_ENTRY_MISMATCH",
        target: "trace",
        message: `trace line ${entry.index} is not valid JSON`,
      });
    }
  }

  for (const attempt of manifest.attempts) {
    for (const call of attempt.model_calls) {
      referencedHashes.add(call.sha256);
      const record = byHash.get(call.sha256);
      const modelCall = isRecord(record?.model_call) ? record.model_call : undefined;
      if (record?.record_type !== "model_call" || modelCall?.model_call_id !== call.model_call_id) {
        issues.push({
          code: "TRACE_REFERENCE_MISMATCH",
          target: `model_call:${call.model_call_id}`,
          message: `model call ${call.model_call_id} hash does not resolve to its trace record`,
        });
      }
    }
    for (const call of attempt.tool_calls) {
      referencedHashes.add(call.sha256);
      const record = byHash.get(call.sha256);
      const toolCall = isRecord(record?.tool_call) ? record.tool_call : undefined;
      if (record?.record_type !== "tool_call" || toolCall?.tool_call_id !== call.tool_call_id) {
        issues.push({
          code: "TRACE_REFERENCE_MISMATCH",
          target: `tool_call:${call.tool_call_id}`,
          message: `tool call ${call.tool_call_id} hash does not resolve to its trace record`,
        });
      } else {
        await verifyToolArtifacts(call.tool_call_id, toolCall.artifacts, store, issues);
      }
    }
    if (attempt.resources !== null) {
      referencedHashes.add(attempt.resources.sha256);
      const record = byHash.get(attempt.resources.sha256);
      if (record?.record_type !== "resource_record") {
        issues.push({
          code: "TRACE_REFERENCE_MISMATCH",
          target: `resources:${attempt.attempt_id}`,
          message: `resource record for attempt ${attempt.attempt_id} does not resolve to its trace record`,
        });
      }
    }
  }

  for (const entry of manifest.trace.entries) {
    if (!referencedHashes.has(entry.sha256)) {
      issues.push({
        code: "TRACE_REFERENCE_MISMATCH",
        target: "trace",
        message: `trace entry ${entry.index} (${entry.record_type}) is not referenced by any sealed attempt`,
      });
    }
  }
}

async function verifyToolArtifacts(
  toolCallId: string,
  artifacts: unknown,
  store: ArtifactStore,
  issues: VerificationIssue[],
): Promise<void> {
  if (!Array.isArray(artifacts)) return;
  for (const item of artifacts) {
    if (!isRecord(item) || typeof item.sha256 !== "string" || typeof item.size_bytes !== "number") {
      issues.push({
        code: "TRACE_REFERENCE_MISMATCH",
        target: `tool_call:${toolCallId}`,
        message: `tool call ${toolCallId} has an invalid artifact reference in trace`,
      });
      continue;
    }
    await fetchVerifiedArtifact(
      store,
      { sha256: item.sha256, size_bytes: item.size_bytes },
      `tool_artifact:${toolCallId}`,
      issues,
    );
  }
}

async function verifyDeliverables(
  manifest: RunEvidenceManifest,
  store: ArtifactStore,
  issues: VerificationIssue[],
): Promise<void> {
  const byId = new Map(manifest.deliverables.map((item) => [item.deliverable_id, item]));
  for (const deliverable of manifest.deliverables) {
    await fetchVerifiedArtifact(
      store,
      deliverable.content,
      "deliverable",
      issues,
      deliverable.deliverable_id,
    );
  }

  const scoringRefs = manifest.scoring.input.deliverables;
  const attemptRefs = manifest.attempts.flatMap((attempt) => attempt.deliverables);
  if (
    !sameDeliverableRefs(scoringRefs, attemptRefs) ||
    !sameDeliverableRefs(
      scoringRefs,
      manifest.deliverables.map((item) => ({
        deliverable_id: item.deliverable_id,
        sha256: item.content.sha256,
      })),
    ) ||
    manifest.scoring.input.events_sha256 !== manifest.events.sha256 ||
    manifest.scoring.input.trace_sha256 !== manifest.trace.sha256 ||
    manifest.deliverables.some((item) => !byId.has(item.deliverable_id))
  ) {
    issues.push({
      code: "DELIVERABLE_REFERENCE_MISMATCH",
      target: "scoring.input",
      message:
        "scoring input or attempt deliverable references do not match sealed deliverable hashes",
    });
  }

  for (const attempt of manifest.attempts) {
    for (const ref of attempt.deliverables) {
      const deliverable = byId.get(ref.deliverable_id);
      if (
        deliverable === undefined ||
        deliverable.attempt_id !== attempt.attempt_id ||
        deliverable.content.sha256 !== ref.sha256
      ) {
        issues.push({
          code: "DELIVERABLE_REFERENCE_MISMATCH",
          target: deliverable?.deliverable_id ?? ref.deliverable_id,
          deliverable_id: ref.deliverable_id,
          message: `attempt ${attempt.attempt_id} deliverable reference ${ref.deliverable_id} does not match sealed deliverable entry`,
        });
      }
    }
  }
}

async function fetchVerifiedArtifact(
  store: ArtifactStore,
  pointer: ArtifactPointer,
  target: string,
  issues: VerificationIssue[],
  deliverableId?: string,
): Promise<Uint8Array | undefined> {
  const extra = deliverableId === undefined ? {} : { deliverable_id: deliverableId };
  const bytes = await store.get(pointer.sha256);
  if (bytes === undefined) {
    issues.push({
      code: "ARTIFACT_MISSING",
      target,
      ...extra,
      message: `${target} artifact ${pointer.sha256} is missing from artifact store`,
    });
    return undefined;
  }
  const actual = sha256OfBytes(bytes);
  if (actual !== pointer.sha256 || bytes.byteLength !== pointer.size_bytes) {
    issues.push({
      code: "ARTIFACT_HASH_MISMATCH",
      target,
      ...extra,
      expected_sha256: pointer.sha256,
      actual_sha256: actual,
      message: `${target} artifact bytes hash to ${actual}, expected ${pointer.sha256}`,
    });
    return undefined;
  }
  return bytes;
}

function verifyJsonlLines(
  bytes: Uint8Array,
  expectedCount: number,
  entries: readonly { readonly sequence?: number; readonly sha256: string }[],
  target: string,
  countCode: VerificationIssueCode,
  entryCode: VerificationIssueCode,
  issues: VerificationIssue[],
): string[] {
  const lines = parseJsonlLines(bytes);
  if (lines.length !== expectedCount || lines.length !== entries.length) {
    issues.push({
      code: countCode,
      target,
      message: `${target} artifact has ${lines.length} lines, manifest declares ${expectedCount}`,
    });
  }
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]!;
    const line = lines[index];
    if (line === undefined || sha256OfBytes(utf8(line)) !== entry.sha256) {
      issues.push({
        code: entryCode,
        target,
        ...(entry.sequence === undefined ? {} : { sequence: entry.sequence }),
        message: `${target} line ${index} missing or hash mismatch against manifest entry`,
      });
    }
  }
  return lines;
}

function sameDeliverableRefs(a: readonly DeliverableRef[], b: readonly DeliverableRef[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort((x, y) => x.deliverable_id.localeCompare(y.deliverable_id));
  const sortedB = [...b].sort((x, y) => x.deliverable_id.localeCompare(y.deliverable_id));
  return canonicalJson(sortedA) === canonicalJson(sortedB);
}

function toSealedDeliverable(
  deliverable: DeliverableView,
  content: ArtifactPointer,
): SealedDeliverable {
  return {
    deliverable_id: deliverable.deliverable_id,
    attempt_id: deliverable.attempt_id,
    name: deliverable.name,
    media_type: deliverable.media_type,
    source: deliverable.source,
    source_path: deliverable.source_path,
    formality: deliverable.formality,
    notice: deliverable.notice,
    content: { sha256: content.sha256, size_bytes: content.size_bytes },
  };
}

function jsonlBytes(lines: readonly string[]): Uint8Array {
  return utf8(lines.length === 0 ? "" : `${lines.join("\n")}\n`);
}

function parseJsonlLines(bytes: Uint8Array): string[] {
  const text = new TextDecoder().decode(bytes);
  if (text.length === 0) return [];
  const withoutTrailing = text.endsWith("\n") ? text.slice(0, -1) : text;
  return withoutTrailing.split("\n");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
