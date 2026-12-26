import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import { validateManifest } from "../evaluation-definition/manifest/validate";
import { buildRunPlan, type RunPlan } from "../execution-orchestration/plan/run-plan";
import { withDatabase } from "./database";
import { type ControlPlaneResult, fail, ok } from "./result";

export async function previewRunPlan(
  manifestId: string,
  manifestVersion: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<RunPlan>> {
  return withDatabase("plan.preview", databaseUrlFlag, async (sql) => {
    const found = await new PostgresManifestRegistry(sql).find(manifestId, manifestVersion);
    if (found === undefined) {
      return fail("plan.preview", [`no registered manifest ${manifestId} ${manifestVersion}`], {
        code: "NOT_FOUND",
        message: `manifest ${manifestId} ${manifestVersion} is not registered; register it before previewing a plan`,
      });
    }
    const validation = validateManifest(found.document);
    if (!validation.ok) {
      return fail(
        "plan.preview",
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
    return ok("plan.preview", describePlan(plan), plan);
  });
}

function describePlan(plan: RunPlan): readonly string[] {
  const { coverage, expansion } = plan;
  return [
    `plan preview ${plan.manifest.manifest_id} ${plan.manifest.manifest_version} (${plan.formality})`,
    `  plan ${plan.plan_id} · content ${plan.manifest.content_hash}`,
    `  runs ${coverage.total_runs} = ${coverage.strata} strata (${coverage.tasks} tasks, ${coverage.worlds} worlds) × ${coverage.candidates} candidates × ${coverage.repetitions} repetitions`,
    `  waves ${coverage.waves} · random seed ${expansion.random_seed} · strategy ${expansion.strategy}`,
    `  candidate order (first wave): ${plan.candidate_order.join(", ")}`,
    ...coverage.by_task.map(
      (task) =>
        `  task ${task.task_id} (${task.public_code}): ${task.runs} runs across ${task.strata} strata`,
    ),
    ...coverage.by_world.map(
      (world) => `  world ${world.world_id}: ${world.runs} runs across ${world.tasks} tasks`,
    ),
    ...describeStratumInterleaving(plan),
  ];
}

function describeStratumInterleaving(plan: RunPlan): readonly string[] {
  const lines: string[] = [];
  let currentKey = "";
  let currentParts: string[] = [];
  let stratumLabel = "";

  for (const wave of plan.waves) {
    const key = `${wave.stratum}`;
    if (key !== currentKey && currentParts.length > 0) {
      lines.push(`  interleaving ${stratumLabel}: ${currentParts.join(" | ")}`);
      currentParts = [];
    }
    currentKey = key;
    stratumLabel = `${wave.task_id} @ ${wave.world_id}`;
    currentParts.push(`rep ${wave.repetition} [${wave.candidate_order.join(", ")}]`);
  }
  if (currentParts.length > 0) {
    lines.push(`  interleaving ${stratumLabel}: ${currentParts.join(" | ")}`);
  }
  return lines;
}
