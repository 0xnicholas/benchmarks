import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import { validateManifest } from "../evaluation-definition/manifest/validate";
import { computeContentHash } from "../evaluation-definition/manifest/content-hash";
import { buildRunPlan } from "../execution-orchestration/plan/run-plan";
import {
  derivedId,
  PostgresRunStore,
  type RunDetailView,
} from "../execution-orchestration/run/postgres-run-store";
import { runCommonAgentLoop } from "../task-execution/agent-loop";
import { FakeCandidateAdapter } from "../task-execution/candidate-adapter";
import type { FakeScript } from "../task-execution/model-adapter";
import { defaultFakeScript, validateFakeScript } from "../task-execution/fake-script";
import { withDatabase } from "./database";
import { type ControlPlaneResult, fail, ok } from "./result";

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
        [`stored manifest ${manifestId} ${manifestVersion} failed validation`],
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
      return ok("run.start", describeRun(existing), existing);
    }

    const task = manifest.task_set.tasks.find((entry) => entry.task_id === planned.task_id)!;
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
        if (replayed !== undefined) {
          return ok("run.start", describeRun(replayed), replayed);
        }
      }
      throw error;
    }

    let reportedVersionFingerprint: string | null = null;
    const outcome = await runCommonAgentLoop({
      model_id: candidate.model.model_id,
      task_prompt: task.prompt,
      context_policy: manifest.common_config.context_policy,
      budget: manifest.common_config.budget,
      adapter,
      on_model_call: async (record) => {
        if (record.response !== null) {
          reportedVersionFingerprint = record.response.version_fingerprint;
        }
        await store.recordModelCall({
          run_id: planned.run_id,
          attempt_id: attemptId,
          model_id: candidate.model.model_id,
          model_call_id: derivedId("call", `${attemptId}:${record.turn_number}`),
          occurred_at: new Date().toISOString(),
          ...record,
        });
      },
    });

    await store.finishExecution({
      run_id: planned.run_id,
      attempt_id: attemptId,
      execution_status: outcome.status,
      stop_reason: outcome.stop_reason,
      failure: outcome.failure,
      reported_version_fingerprint: reportedVersionFingerprint,
      finished_at: new Date().toISOString(),
    });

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

async function loadFakeScript(
  scriptPath: string | undefined,
): Promise<{ ok: true; script: FakeScript } | ReturnType<typeof fail> | null> {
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

function blindCandidateId(manifestContentHash: string, candidateId: string): string {
  const digest = computeContentHash({
    purpose: "candidate-blinding",
    manifest_content_hash: manifestContentHash,
    candidate_id: candidateId,
  }).slice("sha256:".length);
  return `blind_${digest.slice(0, 24)}`;
}

function describeRun(detail: RunDetailView): readonly string[] {
  const { run } = detail;
  return [
    `run ${run.run_id} (${run.public_code}) [${run.formality}]`,
    `  manifest ${run.manifest.manifest_id} ${run.manifest.manifest_version} · plan ${run.plan_id}`,
    `  statuses execution=${run.execution_status} validity=${run.validity_status} scoring=${run.scoring_status} cost=${run.cost_status}`,
    `  attempts ${detail.attempts.length} (${detail.attempts.map((item) => item.attempt_id).join(", ")}) · blinded candidate ${run.blinded_candidate_id}`,
  ];
}
