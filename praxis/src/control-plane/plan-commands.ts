import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import { validateManifest } from "../evaluation-definition/manifest/validate";
import { buildRunPlan, type RunPlan } from "../execution-orchestration/plan/run-plan";
import { withDatabase } from "./database";
import { type ControlPlaneResult, fail, ok } from "./result";

export type PlanPreviewData = RunPlan;

export async function previewRunPlan(
  manifestId: string,
  manifestVersion: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<PlanPreviewData>> {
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
    const { coverage, expansion } = plan;
    return ok(
      "plan.preview",
      [
        `plan preview ${manifest.manifest_id} ${manifest.manifest_version} (${manifest.formality})`,
        `  plan ${plan.plan_id} · content ${manifest.content_hash}`,
        `  runs ${coverage.total_runs} = ${coverage.strata} strata (${coverage.tasks} tasks, ${coverage.worlds} worlds) × ${coverage.candidates} candidates × ${coverage.repetitions} repetitions`,
        `  waves ${coverage.waves} · random seed ${expansion.random_seed}`,
        `  candidate order (first wave): ${plan.candidate_order.join(", ")}`,
      ],
      plan,
    );
  });
}
