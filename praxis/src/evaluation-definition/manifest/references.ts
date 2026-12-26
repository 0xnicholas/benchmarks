import type { Issue } from "./issues";
import type { EvaluationManifest } from "./types";

export function checkIdentifiers(manifest: EvaluationManifest): readonly Issue[] {
  return [
    ...duplicateIdentifiers("/worlds", manifest.worlds, (world) => world.world_id, "/world_id"),
    ...duplicateIdentifiers(
      "/candidates",
      manifest.candidates,
      (candidate) => candidate.candidate_id,
      "/candidate_id",
    ),
    ...duplicateIdentifiers(
      "/scorers",
      manifest.scorers,
      (scorer) => scorer.scorer_id,
      "/scorer_id",
    ),
    ...duplicateIdentifiers(
      "/task_set/tasks",
      manifest.task_set.tasks,
      (task) => task.task_id,
      "/task_id",
    ),
    ...duplicateIdentifiers(
      "/task_set/tasks",
      manifest.task_set.tasks,
      (task) => task.public_code,
      "/public_code",
    ),
  ];
}

function duplicateIdentifiers<T>(
  listPath: string,
  items: readonly T[],
  identifier: (item: T) => string,
  fieldPath: string,
): readonly Issue[] {
  const seen = new Map<string, number>();
  const issues: Issue[] = [];
  items.forEach((item, index) => {
    const value = identifier(item);
    const first = seen.get(value);
    if (first === undefined) {
      seen.set(value, index);
      return;
    }
    issues.push({
      code: "DUPLICATE_IDENTIFIER",
      path: `${listPath}/${index}${fieldPath}`,
      message: `${JSON.stringify(value)} is already used by ${listPath}/${first}`,
    });
  });
  return issues;
}

export function checkReferences(manifest: EvaluationManifest): readonly Issue[] {
  const worldIds = new Set(manifest.worlds.map((world) => world.world_id));
  const scorerIds = new Set(manifest.scorers.map((scorer) => scorer.scorer_id));
  const candidates = new Map(
    manifest.candidates.map((candidate) => [candidate.candidate_id, candidate]),
  );
  const pricedCandidates = new Set(
    manifest.price_snapshot.entries.map((entry) => entry.candidate_id),
  );
  const issues: Issue[] = [];

  manifest.task_set.tasks.forEach((task, taskIndex) => {
    task.world_ids.forEach((worldId, worldIndex) => {
      if (!worldIds.has(worldId)) {
        issues.push(
          dangling(
            `/task_set/tasks/${taskIndex}/world_ids/${worldIndex}`,
            `world ${JSON.stringify(worldId)}`,
          ),
        );
      }
    });
    task.scorer_ids.forEach((scorerId, scorerIndex) => {
      if (!scorerIds.has(scorerId)) {
        issues.push(
          dangling(
            `/task_set/tasks/${taskIndex}/scorer_ids/${scorerIndex}`,
            `scorer ${JSON.stringify(scorerId)}`,
          ),
        );
      }
    });
  });

  manifest.price_snapshot.entries.forEach((entry, entryIndex) => {
    const candidate = candidates.get(entry.candidate_id);
    if (candidate === undefined) {
      issues.push(
        dangling(
          `/price_snapshot/entries/${entryIndex}/candidate_id`,
          `candidate ${JSON.stringify(entry.candidate_id)}`,
        ),
      );
      return;
    }
    if (candidate.model.model_id !== entry.model_id) {
      issues.push({
        code: "INVALID_REFERENCE",
        path: `/price_snapshot/entries/${entryIndex}/model_id`,
        message: `candidate ${JSON.stringify(entry.candidate_id)} uses model ${JSON.stringify(candidate.model.model_id)}, not ${JSON.stringify(entry.model_id)}`,
      });
    }
  });

  manifest.candidates.forEach((candidate, candidateIndex) => {
    if (!pricedCandidates.has(candidate.candidate_id)) {
      issues.push({
        code: "INVALID_REFERENCE",
        path: `/candidates/${candidateIndex}`,
        message: `no price snapshot entry covers candidate ${JSON.stringify(candidate.candidate_id)}`,
      });
    }
  });

  return issues;
}

function dangling(path: string, target: string): Issue {
  return { code: "INVALID_REFERENCE", path, message: `references undefined ${target}` };
}
