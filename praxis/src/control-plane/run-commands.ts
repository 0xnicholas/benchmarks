import { PostgresCostLedger } from "../cost-ledger/postgres-cost-ledger";
import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import { validateManifest } from "../evaluation-definition/manifest/validate";
import { buildRunPlan } from "../execution-orchestration/plan/run-plan";
import { blindCandidateId } from "../execution-orchestration/run/blinding";
import {
  derivedId,
  PostgresRunStore,
  type RunDetailView,
  type ToolCallRecordInput,
} from "../execution-orchestration/run/postgres-run-store";
import {
  type AgentLoopOutcome,
  type LoopModelCallRecord,
  runCommonAgentLoop,
} from "../task-execution/agent-loop";
import { FakeCandidateAdapter } from "../task-execution/candidate-adapter";
import type { FakeScript } from "../task-execution/model-adapter";
import { defaultFakeScript, validateFakeScript } from "../task-execution/fake-script";
import { FakeSandboxAdapter } from "../task-execution/fake-sandbox-adapter";
import { FakeToolGateway, type SimulatedToolFault } from "../task-execution/fake-tool-gateway";
import { loadWorldSnapshot } from "../task-execution/world-snapshot";
import { withDatabase } from "./database";
import { type ControlPlaneResult, type ErrorResult, fail, ok } from "./result";

export async function startRun(
  manifestId: string,
  manifestVersion: string,
  plannedRunId: string,
  scriptPath: string | undefined,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<RunDetailView>> {
  const loadedScript = await loadFakeScript(scriptPath);
  if (loadedScript !== null && !loadedScript.ok) {
    return loadedScript;
  }

  return withDatabase("run.start", databaseUrlFlag, async (sql) => {
    const found = await new PostgresManifestRegistry(sql).find(manifestId, manifestVersion);
    if (found === undefined) {
      return fail("run.start", [`no registered manifest ${manifestId} ${manifestVersion}`], {
        code: "NOT_FOUND",
        message: `manifest ${manifestId} ${manifestVersion} is not registered`,
      });
    }
    const validation = validateManifest(found.document);
    if (!validation.ok) {
      return fail(
        "run.start",
        [
          `stored manifest ${manifestId} ${manifestVersion} failed validation`,
          ...validation.issues.map(
            (issue) => `  ${issue.path || "/"}: ${issue.code} — ${issue.message}`,
          ),
        ],
        {
          code: "INVALID_MANIFEST",
          message: `stored manifest ${manifestId} ${manifestVersion} failed validation`,
          issues: validation.issues,
        },
      );
    }
    const manifest = validation.manifest;
    const plan = buildRunPlan(manifest);
    const planned = plan.runs.find((entry) => entry.run_id === plannedRunId);
    if (planned === undefined) {
      return fail(
        "run.start",
        [`planned run ${plannedRunId} is not part of plan ${plan.plan_id}`],
        {
          code: "NOT_FOUND",
          message: `run ${plannedRunId} is not in the plan for manifest ${manifestId} ${manifestVersion} (plan ${plan.plan_id}); preview the plan to pick a planned run_id`,
          details: { plan_id: plan.plan_id },
        },
      );
    }

    const store = new PostgresRunStore(sql);
    const existing = await store.findByRunId(planned.run_id);
    if (existing !== undefined) {
      if (existing.run.execution_status === "running") {
        return fail(
          "run.start",
          [`run ${planned.run_id} already has an unfinished attempt and is still running`],
          {
            code: "RUN_IN_PROGRESS",
            message: `run ${planned.run_id} is already running; re-execution and recovery are not performed by run start`,
            details: { run_id: planned.run_id, attempt_id: existing.attempts[0]?.attempt_id },
          },
        );
      }
      return ok("run.start", describeRun(existing), existing);
    }

    const task = manifest.task_set.tasks.find((entry) => entry.task_id === planned.task_id)!;
    const taskPrompt = task.prompt;
    const contextPolicy = manifest.common_config.context_policy;
    if (taskPrompt === undefined || contextPolicy === undefined) {
      const missing = [
        ...(taskPrompt === undefined ? [`task ${task.task_id} prompt`] : []),
        ...(contextPolicy === undefined ? ["common_config.context_policy"] : []),
      ];
      return fail(
        "run.start",
        [
          `manifest ${manifestId} ${manifestVersion} lacks execution input: ${missing.join(", ")}`,
          "  register a new manifest version that freezes task prompts and context_policy before starting a run",
        ],
        {
          code: "MISSING_EXECUTION_INPUT",
          message: `manifest ${manifestId} ${manifestVersion} must freeze ${missing.join(" and ")} to start a run; register a new manifest version with these fields`,
        },
      );
    }

    const candidate = manifest.candidates.find(
      (entry) => entry.candidate_id === planned.candidate_id,
    )!;
    if (candidate.adapter.kind !== "fake" || candidate.model.provider !== "fake") {
      return fail(
        "run.start",
        [
          `candidate ${candidate.candidate_id} uses adapter kind ${candidate.adapter.kind}, not fake`,
          "  single-run execution currently supports only fake adapters; no real provider is contacted",
        ],
        {
          code: "UNSUPPORTED_ADAPTER",
          message: `run ${planned.run_id} candidate ${candidate.candidate_id} must use a fake adapter (got ${candidate.adapter.kind})`,
        },
      );
    }

    const script = loadedScript?.script ?? defaultFakeScript(task, candidate);
    if (!scriptCoversLoop(script, manifest.common_config.budget.max_model_turns)) {
      return fail(
        "run.start",
        [
          `fake script has only ${script.steps.length} step(s), fewer than max_model_turns=${manifest.common_config.budget.max_model_turns}, and none is final or a transport error`,
          "  add enough scripted steps to reach either a terminating response/error or the frozen turn budget",
        ],
        {
          code: "INVALID_SCRIPT",
          message: `fake script would run out after ${script.steps.length} non-final step(s) before reaching max_model_turns=${manifest.common_config.budget.max_model_turns}`,
        },
      );
    }

    const world = manifest.worlds.find((entry) => entry.world_id === planned.world_id)!;
    const loadedSnapshot = loadWorldSnapshot(world);
    if (!loadedSnapshot.ok) {
      return fail("run.start", [loadedSnapshot.message], {
        code: loadedSnapshot.code,
        message: loadedSnapshot.message,
      });
    }

    const adapter = new FakeCandidateAdapter(
      {
        kind: "fake",
        candidate_id: candidate.candidate_id,
        model_id: candidate.model.model_id,
        adapter_version: candidate.adapter.adapter_version,
        version_fingerprint: candidate.adapter.version_fingerprint,
      },
      script,
    );

    const startedAt = new Date().toISOString();
    const attemptId = derivedId("attempt", `${planned.run_id}:1`);
    const blindedCandidateId = blindCandidateId(manifest.content_hash, candidate.candidate_id);
    try {
      await store.createRunning({
        run_id: planned.run_id,
        plan_id: plan.plan_id,
        plan_position: planned.position,
        manifest_id: manifest.manifest_id,
        manifest_version: manifest.manifest_version,
        manifest_content_hash: manifest.content_hash,
        task_id: task.task_id,
        public_code: planned.public_code,
        world_id: planned.world_id,
        candidate_id: candidate.candidate_id,
        blinded_candidate_id: blindedCandidateId,
        repetition: planned.repetition,
        wave: planned.wave,
        stratum: planned.stratum,
        common_config_id: planned.common_config.common_config_id,
        common_config_version: planned.common_config.version,
        common_config_hash: planned.common_config.content_hash,
        price_snapshot_id: manifest.price_snapshot.price_snapshot_id,
        price_snapshot_version: manifest.price_snapshot.version,
        price_snapshot_hash: manifest.price_snapshot.content_hash,
        formality: planned.formality,
        attempt_id: attemptId,
        adapter_kind: candidate.adapter.kind,
        adapter_version: candidate.adapter.adapter_version,
        expected_version_fingerprint: candidate.adapter.version_fingerprint,
        started_at: startedAt,
      });
    } catch (error) {
      if ((error as { code?: unknown }).code === "23505") {
        const replayed = await store.findByRunId(planned.run_id);
        if (replayed !== undefined && replayed.run.execution_status !== "running") {
          return ok("run.start", describeRun(replayed), replayed);
        }
      }
      throw error;
    }

    const session = await new FakeSandboxAdapter().createSession({
      run_id: planned.run_id,
      attempt_id: attemptId,
      world,
      snapshot: loadedSnapshot.snapshot,
    });
    try {
      await store.recordSandboxCreated({
        run_id: planned.run_id,
        attempt_id: attemptId,
        sandbox_id: session.sandbox_id,
        world_id: session.world_id,
        snapshot_hash: session.snapshot_hash,
        occurred_at: new Date().toISOString(),
      });
      const toolGateway = new FakeToolGateway({
        sandbox: session,
        allowedTools: manifest.common_config.tools,
        faults: collectScriptedToolFaults(script),
      });

      const costLedger = new PostgresCostLedger(sql);
      const markCostFault = async (cause: unknown): Promise<void> => {
        const message = cause instanceof Error ? cause.message : String(cause);
        try {
          await costLedger.markCollectionFailure({
            run_id: planned.run_id,
            attempt_id: attemptId,
            occurred_at: new Date().toISOString(),
            currency: manifest.price_snapshot.currency,
            message,
          });
        } catch {
          // Cost faults must never propagate into execution, validity or scoring state.
        }
      };

      let reportedVersionFingerprint: string | null = null;
      const loopInput = {
        model_id: candidate.model.model_id,
        task_prompt: taskPrompt,
        context_policy: contextPolicy,
        budget: manifest.common_config.budget,
        adapter,
        tool_gateway: toolGateway,
        on_model_call: async (record: LoopModelCallRecord) => {
          if (record.response !== null) {
            reportedVersionFingerprint = record.response.version_fingerprint;
          }
          const modelCallId = derivedId("call", `${attemptId}:${record.turn_number}`);
          const occurredAt = new Date().toISOString();
          await store.recordModelCall({
            run_id: planned.run_id,
            attempt_id: attemptId,
            model_id: candidate.model.model_id,
            model_call_id: modelCallId,
            occurred_at: occurredAt,
            ...record,
          });
          try {
            await costLedger.recordModelUsage({
              run_id: planned.run_id,
              attempt_id: attemptId,
              model_call_id: modelCallId,
              turn_number: record.turn_number,
              candidate_id: candidate.candidate_id,
              model_id: candidate.model.model_id,
              call_status: record.response !== null ? "succeeded" : "transport_error",
              provider_request_id:
                record.response?.provider_request_id ?? record.error?.provider_request_id ?? null,
              raw_usage:
                record.response !== null ? record.response.usage : (record.error?.usage ?? null),
              occurred_at: occurredAt,
              price_snapshot: manifest.price_snapshot,
            });
          } catch (costError) {
            await markCostFault(costError);
          }
          return modelCallId;
        },
        on_tool_call: async (record: ToolCallRecordInput) => {
          const occurredAt = new Date().toISOString();
          await store.recordToolCall({
            run_id: planned.run_id,
            attempt_id: attemptId,
            occurred_at: occurredAt,
            ...record,
          });
          try {
            await costLedger.recordToolUsage({
              run_id: planned.run_id,
              attempt_id: attemptId,
              tool_call_id: record.tool_call_id,
              tool_sequence: record.sequence,
              candidate_id: candidate.candidate_id,
              tool_name: record.name,
              tool_version: record.version,
              call_status: record.status,
              raw_usage: { duration_ms: record.duration_ms },
              occurred_at: occurredAt,
              price_snapshot: manifest.price_snapshot,
            });
          } catch (costError) {
            await markCostFault(costError);
          }
        },
      };

      let outcome: AgentLoopOutcome;
      try {
        outcome = await runCommonAgentLoop(loopInput);
      } catch (loopError) {
        try {
          await store.recordSandboxCollection({
            run_id: planned.run_id,
            attempt_id: attemptId,
            sandbox_id: session.sandbox_id,
            world_id: session.world_id,
            snapshot_hash: session.snapshot_hash,
            collection: await session.collect(),
            occurred_at: new Date().toISOString(),
          });
        } catch {
          // Preserve the original loop error when partial collection cannot be persisted.
        }
        throw loopError;
      }

      await store.recordSandboxCollection({
        run_id: planned.run_id,
        attempt_id: attemptId,
        sandbox_id: session.sandbox_id,
        world_id: session.world_id,
        snapshot_hash: session.snapshot_hash,
        collection: await session.collect(),
        occurred_at: new Date().toISOString(),
      });
      try {
        await costLedger.refreshSummaries(planned.run_id, manifest.price_snapshot.currency, {
          terminal: true,
        });
      } catch (costError) {
        await markCostFault(costError);
      }
      await store.finishExecution({
        run_id: planned.run_id,
        attempt_id: attemptId,
        execution_status: outcome.status,
        validity_status: outcome.stop_reason === "adapter_error" ? "pending_approval" : "valid",
        stop_reason: outcome.stop_reason,
        failure: outcome.failure,
        reported_version_fingerprint: reportedVersionFingerprint,
        finished_at: new Date().toISOString(),
      });
    } finally {
      await session.dispose();
    }

    const detail = (await store.findByRunId(planned.run_id))!;
    return ok("run.start", describeRun(detail), detail);
  });
}

export async function showRun(
  runId: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<RunDetailView>> {
  return withDatabase("run.show", databaseUrlFlag, async (sql) => {
    const detail = await new PostgresRunStore(sql).findByRunId(runId);
    if (detail === undefined) {
      return fail("run.show", [`no run ${runId}`], {
        code: "NOT_FOUND",
        message: `run ${runId} does not exist`,
      });
    }
    return ok("run.show", describeRun(detail), detail);
  });
}

function collectScriptedToolFaults(script: FakeScript): ReadonlyMap<string, SimulatedToolFault> {
  const faults = new Map<string, SimulatedToolFault>();
  for (const step of script.steps) {
    if (step.type !== "response") continue;
    for (const call of step.tool_calls ?? []) {
      if (call.id !== undefined && call.fault !== undefined) {
        faults.set(call.id, call.fault);
      }
    }
  }
  return faults;
}

function scriptCoversLoop(script: FakeScript, maxModelTurns: number): boolean {
  return (
    script.steps.length >= maxModelTurns ||
    script.steps.some(
      (step) =>
        step.type === "transport_error" ||
        step.final === true ||
        ((step.tool_calls?.length ?? 0) === 0 && step.final !== false),
    )
  );
}

async function loadFakeScript(
  scriptPath: string | undefined,
): Promise<{ ok: true; script: FakeScript } | ErrorResult | null> {
  if (scriptPath === undefined) {
    return null;
  }
  let text: string;
  try {
    text = await Bun.file(scriptPath).text();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail("run.start", [`cannot read fake script ${scriptPath}: ${message}`], {
      code: "FILE_READ_FAILED",
      message,
    });
  }
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail("run.start", [`fake script ${scriptPath} is not valid JSON: ${message}`], {
      code: "INVALID_SCRIPT",
      message,
    });
  }
  const validated = validateFakeScript(document);
  if (!validated.ok) {
    return fail(
      "run.start",
      [`invalid fake script ${scriptPath}`, ...validated.errors.map((error) => `  ${error}`)],
      {
        code: "INVALID_SCRIPT",
        message: `fake script ${scriptPath} failed schema validation`,
        details: { errors: [...validated.errors] },
      },
    );
  }
  return validated;
}

function describeRun(detail: RunDetailView): readonly string[] {
  const { run } = detail;
  const toolCalls = detail.attempts.flatMap((item) => item.tool_calls);
  const deliverableCount = detail.attempts.reduce(
    (total, item) => total + item.deliverables.length,
    0,
  );
  return [
    `run ${run.run_id} (${run.public_code}) [${run.formality}]`,
    `  manifest ${run.manifest.manifest_id} ${run.manifest.manifest_version} · plan ${run.plan_id}`,
    `  statuses execution=${run.execution_status} validity=${run.validity_status} scoring=${run.scoring_status} cost=${run.cost_status}`,
    `  attempts ${detail.attempts.length} (${detail.attempts.map((item) => item.attempt_id).join(", ")}) · blinded candidate ${run.blinded_candidate_id}`,
    `  tool calls ${toolCalls.length} (failed=${toolCalls.filter((item) => item.status === "failed").length} denied=${toolCalls.filter((item) => item.status === "denied").length}) · deliverables ${deliverableCount}`,
  ];
}
