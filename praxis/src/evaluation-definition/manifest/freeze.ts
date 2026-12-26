import { computeContentHash } from "./content-hash";
import { omitContentHash } from "./content-hash";
import type { EvaluationManifest, HashedComponent } from "./types";

export function withContentHashes(manifest: EvaluationManifest): EvaluationManifest {
  const frozen = {
    ...manifest,
    task_set: freezeComponent(manifest.task_set),
    worlds: manifest.worlds.map(freezeComponent),
    common_config: freezeComponent(manifest.common_config),
    candidates: manifest.candidates.map(freezeComponent),
    scorers: manifest.scorers.map(freezeComponent),
    statistical_plan: freezeComponent(manifest.statistical_plan),
    price_snapshot: freezeComponent(manifest.price_snapshot),
    evidence_schema: freezeComponent(manifest.evidence_schema),
  };
  return { ...frozen, content_hash: computeContentHash(omitContentHash(frozen)) };
}

function freezeComponent<T extends HashedComponent>(component: T): T {
  return { ...component, content_hash: computeContentHash(omitContentHash(component)) };
}
