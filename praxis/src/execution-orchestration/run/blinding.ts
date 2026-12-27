import { computeContentHash } from "../../evaluation-definition/manifest/content-hash";

export function blindCandidateId(manifestContentHash: string, candidateId: string): string {
  const digest = computeContentHash({
    purpose: "candidate-blinding",
    manifest_content_hash: manifestContentHash,
    candidate_id: candidateId,
  }).slice("sha256:".length);
  return `blind_${digest.slice(0, 24)}`;
}
