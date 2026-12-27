import path from "node:path";
import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import { PostgresRunStore } from "../execution-orchestration/run/postgres-run-store";
import { LocalArtifactStore } from "../evidence-storage/artifact-store";
import { PostgresEvidenceSealStore } from "../evidence-storage/postgres-evidence-seal-store";
import {
  EvidenceSealError,
  type RunEvidenceManifest,
  buildRunEvidence,
  verifyRunEvidence,
} from "../evidence-storage/run-evidence";
import { withDatabase } from "./database";
import { type ControlPlaneResult, fail, ok } from "./result";

export interface SealEvidenceData {
  readonly status: "sealed" | "already_sealed";
  readonly run_id: string;
  readonly manifest_sha256: string;
  readonly sealed_at: string;
  readonly manifest: RunEvidenceManifest | null;
}

export interface VerifyEvidenceData {
  readonly status: "verified";
  readonly run_id: string;
  readonly manifest_sha256: string;
  readonly sealed_at: string;
  readonly manifest: RunEvidenceManifest;
}

export function resolveArtifactStoreRoot(flag: string | undefined): string {
  return path.resolve(flag ?? process.env.PRAXIS_ARTIFACT_STORE_DIR ?? ".praxis/artifacts");
}

export async function sealRunEvidence(
  runId: string,
  artifactStoreFlag: string | undefined,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<SealEvidenceData>> {
  return withDatabase(
    "evidence.seal",
    databaseUrlFlag,
    async (sql): Promise<ControlPlaneResult<SealEvidenceData>> => {
      const detail = await new PostgresRunStore(sql).findByRunId(runId);
      if (detail === undefined) {
        return fail("evidence.seal", [`no run ${runId}`], {
          code: "NOT_FOUND",
          message: `run ${runId} does not exist`,
        });
      }

      const artifactStore = new LocalArtifactStore(resolveArtifactStoreRoot(artifactStoreFlag));
      const sealStore = new PostgresEvidenceSealStore(sql);
      const existing = await sealStore.find(runId);
      if (existing !== undefined) {
        return ok(
          "evidence.seal",
          [
            `already sealed run ${runId} (${detail.run.public_code}) · manifest ${existing.manifest_sha256}`,
            "  sealed evidence is immutable; existing manifest and artifacts were left untouched",
          ],
          {
            status: "already_sealed",
            run_id: runId,
            manifest_sha256: existing.manifest_sha256,
            sealed_at: existing.sealed_at,
            manifest: await loadManifestFromStore(artifactStore, existing.manifest_sha256),
          },
        );
      }

      if (detail.run.execution_status === "running" || detail.run.finished_at === null) {
        return fail(
          "evidence.seal",
          [
            `cannot seal run ${runId}: execution_status=${detail.run.execution_status} has not reached a terminal state`,
          ],
          {
            code: "RUN_NOT_TERMINAL",
            message: `run ${runId} must reach a terminal execution state before its evidence can be sealed`,
          },
        );
      }

      const registered = await new PostgresManifestRegistry(sql).find(
        detail.run.manifest.manifest_id,
        detail.run.manifest.manifest_version,
      );
      if (registered === undefined) {
        return fail("evidence.seal", [`no registered manifest for run ${runId}`], {
          code: "NOT_FOUND",
          message: `evaluation manifest ${detail.run.manifest.manifest_id} ${detail.run.manifest.manifest_version} is not registered`,
        });
      }

      const sealedAt = new Date().toISOString();
      try {
        const built = await buildRunEvidence({
          detail,
          disclosureLevel: registered.identity.disclosure_level,
          sealedAt,
          store: artifactStore,
        });
        const outcome = await sealStore.insertIfAbsent({
          run_id: runId,
          schema_version: 1,
          manifest_sha256: built.manifestSha256,
          events_sha256: built.manifest.events.sha256,
          trace_sha256: built.manifest.trace.sha256,
          sealed_at: sealedAt,
        });
        if (!outcome.inserted) {
          return ok(
            "evidence.seal",
            [`already sealed run ${runId} · manifest ${outcome.record.manifest_sha256}`],
            {
              status: "already_sealed",
              run_id: runId,
              manifest_sha256: outcome.record.manifest_sha256,
              sealed_at: outcome.record.sealed_at,
              manifest: await loadManifestFromStore(artifactStore, outcome.record.manifest_sha256),
            },
          );
        }

        return ok(
          "evidence.seal",
          [
            `sealed run ${runId} (${built.manifest.public_code}) [${built.manifest.formality}]`,
            `  manifest artifact ${built.manifestSha256}`,
            `  attempts ${built.manifest.attempts.length} · deliverables ${built.manifest.deliverables.length} · events ${built.manifest.events.count} · trace entries ${built.manifest.trace.count}`,
            `  disclosure ${built.manifest.disclosure_level} · scoring ${built.manifest.scoring.status} · blinded candidate ${built.manifest.blinded_candidate_id}`,
          ],
          {
            status: "sealed",
            run_id: runId,
            manifest_sha256: built.manifestSha256,
            sealed_at: built.manifest.sealed_at,
            manifest: built.manifest,
          },
        );
      } catch (error) {
        if (error instanceof EvidenceSealError) {
          return fail("evidence.seal", [error.message], {
            code: "EVIDENCE_SEAL_FAILED",
            message: error.message,
          });
        }
        throw error;
      }
    },
  );
}

export async function verifyRunEvidenceCommand(
  runId: string,
  artifactStoreFlag: string | undefined,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<VerifyEvidenceData>> {
  return withDatabase("evidence.verify", databaseUrlFlag, async (sql) => {
    const detail = await new PostgresRunStore(sql).findByRunId(runId);
    if (detail === undefined) {
      return fail("evidence.verify", [`no run ${runId}`], {
        code: "NOT_FOUND",
        message: `run ${runId} does not exist`,
      });
    }
    const seal = await new PostgresEvidenceSealStore(sql).find(runId);
    if (seal === undefined) {
      return fail(
        "evidence.verify",
        [`run ${runId} has no sealed evidence manifest; run "praxis evidence seal" first`],
        {
          code: "EVIDENCE_NOT_SEALED",
          message: `run ${runId} evidence has not been sealed`,
        },
      );
    }

    const store = new LocalArtifactStore(resolveArtifactStoreRoot(artifactStoreFlag));
    const manifestBytes = await store.get(seal.manifest_sha256);
    const registered = await new PostgresManifestRegistry(sql).find(
      detail.run.manifest.manifest_id,
      detail.run.manifest.manifest_version,
    );
    const issues = await verifyRunEvidence({
      detail,
      seal,
      manifestBytes,
      disclosureLevel: registered?.identity.disclosure_level,
      manifestContentHash: registered?.identity.content_hash,
      store,
    });

    if (issues.length > 0) {
      return fail(
        "evidence.verify",
        [
          `evidence verification FAILED for run ${runId} (${issues.length} issue(s))`,
          ...issues.map((issue) => `  ${issue.code}: ${issue.message}`),
        ],
        {
          code: "EVIDENCE_VERIFICATION_FAILED",
          message: `run ${runId} evidence failed integrity verification with ${issues.length} issue(s)`,
          details: { run_id: runId, manifest_sha256: seal.manifest_sha256, issues },
        },
      );
    }

    const manifest = JSON.parse(new TextDecoder().decode(manifestBytes!)) as RunEvidenceManifest;
    return ok(
      "evidence.verify",
      [
        `verified run ${runId} (${manifest.public_code}) [${manifest.formality}] · manifest ${seal.manifest_sha256}`,
        `  attempts ${manifest.attempts.length} · deliverables ${manifest.deliverables.length} · events ${manifest.events.count} · trace entries ${manifest.trace.count} · all SHA-256 hashes match`,
      ],
      {
        status: "verified",
        run_id: runId,
        manifest_sha256: seal.manifest_sha256,
        sealed_at: seal.sealed_at,
        manifest,
      },
    );
  });
}

async function loadManifestFromStore(
  store: LocalArtifactStore,
  manifestSha256: string,
): Promise<RunEvidenceManifest | null> {
  const bytes = await store.get(manifestSha256);
  if (bytes === undefined) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as RunEvidenceManifest;
  } catch {
    return null;
  }
}
