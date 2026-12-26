import { createHash } from "node:crypto";
import {
  canonicalJson,
  computeContentHash,
} from "../../evaluation-definition/manifest/content-hash";
import { manifestIdentity } from "../../evaluation-definition/manifest/components";
import type {
  DisclosureLevel,
  EvaluationManifest,
  Formality,
  ManifestIdentity,
} from "../../evaluation-definition/manifest/types";

export const PLAN_EXPANSION_STRATEGY = "task-world-stratified-candidate-interleave" as const;

export interface ConfigBinding {
  readonly common_config_id: string;
  readonly version: string;
  readonly content_hash: string;
}

export interface PlannedRun {
  readonly run_id: string;
  readonly position: number;
  readonly wave: number;
  readonly stratum: number;
  readonly task_id: string;
  readonly public_code: string;
  readonly world_id: string;
  readonly candidate_id: string;
  readonly repetition: number;
  readonly formality: Formality;
  readonly manifest_content_hash: string;
  readonly common_config: ConfigBinding;
}

export interface PlanWave {
  readonly wave: number;
  readonly stratum: number;
  readonly task_id: string;
  readonly world_id: string;
  readonly repetition: number;
  readonly candidate_order: readonly string[];
}

export interface PlanCoverage {
  readonly total_runs: number;
  readonly tasks: number;
  readonly worlds: number;
  readonly candidates: number;
  readonly strata: number;
  readonly waves: number;
  readonly repetitions: number;
  readonly by_candidate: readonly { readonly candidate_id: string; readonly runs: number }[];
  readonly by_task: readonly {
    readonly task_id: string;
    readonly public_code: string;
    readonly runs: number;
    readonly worlds: number;
    readonly strata: number;
  }[];
  readonly by_world: readonly {
    readonly world_id: string;
    readonly runs: number;
    readonly tasks: number;
  }[];
}

export interface RunPlan {
  readonly schema_version: 1;
  readonly plan_id: string;
  readonly formality: Formality;
  readonly disclosure_level: DisclosureLevel;
  readonly manifest: ManifestIdentity;
  readonly expansion: {
    readonly repetitions: number;
    readonly random_seed: string;
    readonly strategy: typeof PLAN_EXPANSION_STRATEGY;
    readonly algorithm_version: 1;
    readonly common_config: ConfigBinding;
  };
  readonly candidate_order: readonly string[];
  readonly coverage: PlanCoverage;
  readonly waves: readonly PlanWave[];
  readonly runs: readonly PlannedRun[];
}

export function buildRunPlan(manifest: EvaluationManifest): RunPlan {
  const random = createSeededRandom(manifest.plan.random_seed);
  const configBinding: ConfigBinding = {
    common_config_id: manifest.common_config.common_config_id,
    version: manifest.common_config.version,
    content_hash: manifest.common_config.content_hash,
  };
  const candidateIds = manifest.candidates.map((candidate) => candidate.candidate_id);

  const runs: PlannedRun[] = [];
  const waves: PlanWave[] = [];
  const worldTaskIds = new Map<string, Set<string>>();
  let stratumIndex = 0;

  for (const task of manifest.task_set.tasks) {
    for (const worldId of task.world_ids) {
      stratumIndex += 1;
      const taskIds = worldTaskIds.get(worldId) ?? new Set<string>();
      taskIds.add(task.task_id);
      worldTaskIds.set(worldId, taskIds);

      for (let repetition = 1; repetition <= manifest.plan.repetitions; repetition += 1) {
        const shuffled = shuffle(candidateIds, random);
        const waveNumber = waves.length + 1;
        waves.push({
          wave: waveNumber,
          stratum: stratumIndex,
          task_id: task.task_id,
          world_id: worldId,
          repetition,
          candidate_order: shuffled,
        });
        for (const candidateId of shuffled) {
          const position = runs.length + 1;
          runs.push({
            run_id: planRunId({
              manifest_content_hash: manifest.content_hash,
              task_id: task.task_id,
              world_id: worldId,
              candidate_id: candidateId,
              repetition,
            }),
            position,
            wave: waveNumber,
            stratum: stratumIndex,
            task_id: task.task_id,
            public_code: task.public_code,
            world_id: worldId,
            candidate_id: candidateId,
            repetition,
            formality: manifest.formality,
            manifest_content_hash: manifest.content_hash,
            common_config: configBinding,
          });
        }
      }
    }
  }

  const firstWaveOrder = waves[0]?.candidate_order ?? [];
  const candidateOrder = firstWaveOrder.length > 0 ? [...firstWaveOrder] : candidateIds;
  const coverage: PlanCoverage = {
    total_runs: runs.length,
    tasks: manifest.task_set.tasks.length,
    worlds: manifest.worlds.length,
    candidates: manifest.candidates.length,
    strata: stratumIndex,
    waves: waves.length,
    repetitions: manifest.plan.repetitions,
    by_candidate: manifest.candidates.map((candidate) => ({
      candidate_id: candidate.candidate_id,
      runs: runs.filter((run) => run.candidate_id === candidate.candidate_id).length,
    })),
    by_task: manifest.task_set.tasks.map((task) => ({
      task_id: task.task_id,
      public_code: task.public_code,
      runs: runs.filter((run) => run.task_id === task.task_id).length,
      worlds: task.world_ids.length,
      strata: task.world_ids.length,
    })),
    by_world: manifest.worlds.map((world) => ({
      world_id: world.world_id,
      runs: runs.filter((run) => run.world_id === world.world_id).length,
      tasks: worldTaskIds.get(world.world_id)?.size ?? 0,
    })),
  };

  const identity = manifestIdentity(manifest);
  const planCore = {
    schema_version: 1 as const,
    formality: manifest.formality,
    disclosure_level: manifest.disclosure_level,
    manifest: identity,
    expansion: {
      repetitions: manifest.plan.repetitions,
      random_seed: manifest.plan.random_seed,
      strategy: PLAN_EXPANSION_STRATEGY,
      algorithm_version: 1 as const,
      common_config: configBinding,
    },
    candidate_order: candidateOrder,
    coverage,
    waves,
    runs,
  };
  const planDigest = createHash("sha256").update(canonicalJson(planCore), "utf8").digest("hex");
  return { ...planCore, plan_id: `plan_${planDigest.slice(0, 32)}` };
}

export function planRunId(input: {
  readonly manifest_content_hash: string;
  readonly task_id: string;
  readonly world_id: string;
  readonly candidate_id: string;
  readonly repetition: number;
}): string {
  const digest = computeContentHash(input).slice("sha256:".length);
  return `run_${digest.slice(0, 32)}`;
}

function shuffle(values: readonly string[], next: () => number): string[] {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const pick = Math.floor(next() * (index + 1));
    const current = copy[index]!;
    copy[index] = copy[pick]!;
    copy[pick] = current;
  }
  return copy;
}

function createSeededRandom(seed: string): () => number {
  let counter = 0;
  let pool = Buffer.alloc(0);
  return () => {
    if (pool.length < 4) {
      pool = Buffer.concat([
        pool,
        createHash("sha256").update(`${seed}:${counter}`, "utf8").digest(),
      ]);
      counter += 1;
    }
    const value = pool.readUInt32BE(0);
    pool = pool.subarray(4);
    return value / 0x1_0000_0000;
  };
}
