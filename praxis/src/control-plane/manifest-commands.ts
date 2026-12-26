import { componentCounts, manifestIdentity } from "../evaluation-definition/manifest/components";
import type { Issue } from "../evaluation-definition/manifest/issues";
import { PostgresManifestRegistry } from "../evaluation-definition/manifest/postgres-registry";
import type { EvaluationManifest, ManifestIdentity } from "../evaluation-definition/manifest/types";
import { validateManifest } from "../evaluation-definition/manifest/validate";
import { withDatabase } from "./database";
import { type ControlPlaneResult, type ErrorResult, fail, ok } from "./result";

type ManifestCommand = "manifest.validate" | "manifest.register";

export interface ManifestComponents {
  readonly tasks: number;
  readonly worlds: number;
  readonly candidates: number;
  readonly scorers: number;
}

export interface ManifestValidateData {
  readonly manifest: ManifestIdentity;
  readonly components: ManifestComponents;
}

export interface ManifestRegisterData {
  readonly status: "registered" | "already_registered";
  readonly manifest: ManifestIdentity;
  readonly components: ManifestComponents;
}

export interface ManifestShowData {
  readonly manifest: ManifestIdentity & { readonly registered_at: string };
  readonly document: EvaluationManifest;
}

export async function validateManifestFile(
  filePath: string,
): Promise<ControlPlaneResult<ManifestValidateData>> {
  const parsed = await readJsonDocument(filePath);
  if (!parsed.ok) {
    return fileReadFailure("manifest.validate", filePath, parsed.message);
  }
  const validation = validateManifest(parsed.document);
  if (!validation.ok) {
    return invalidManifest("manifest.validate", validation.issues, filePath);
  }
  const manifest = validation.manifest;
  const components = componentCounts(manifest);
  return ok(
    "manifest.validate",
    [
      `valid ${manifest.manifest_id} ${manifest.manifest_version}`,
      ...describeManifest(manifest, components),
    ],
    { manifest: manifestIdentity(manifest), components },
  );
}

export async function registerManifestFile(
  filePath: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<ManifestRegisterData>> {
  const parsed = await readJsonDocument(filePath);
  if (!parsed.ok) {
    return fileReadFailure("manifest.register", filePath, parsed.message);
  }
  const validation = validateManifest(parsed.document);
  if (!validation.ok) {
    return invalidManifest("manifest.register", validation.issues, filePath);
  }
  const manifest = validation.manifest;
  const identity = manifestIdentity(manifest);
  const components = componentCounts(manifest);
  return withDatabase("manifest.register", databaseUrlFlag, async (sql) => {
    const outcome = await new PostgresManifestRegistry(sql).register(manifest);
    if (outcome.status === "conflict") {
      return fail(
        "manifest.register",
        [
          `version conflict ${identity.manifest_id} ${identity.manifest_version}`,
          `  registered content ${outcome.registeredContentHash}`,
          `  submitted content ${identity.content_hash}`,
          "  one manifest version binds exactly one content; register this change as a new version",
        ],
        {
          code: "VERSION_CONFLICT",
          message: `${identity.manifest_id} ${identity.manifest_version} is already registered with different content (${outcome.registeredContentHash}); register this content as a new manifest version`,
          details: {
            manifest_id: identity.manifest_id,
            manifest_version: identity.manifest_version,
            registered_content_hash: outcome.registeredContentHash,
            submitted_content_hash: identity.content_hash,
          },
        },
      );
    }
    return ok(
      "manifest.register",
      [
        `${outcome.status === "registered" ? "registered" : "already registered"} ${identity.manifest_id} ${identity.manifest_version}`,
        ...describeManifest(manifest, components),
      ],
      { status: outcome.status, manifest: identity, components },
    );
  });
}

export async function showManifest(
  manifestId: string,
  manifestVersion: string,
  databaseUrlFlag: string | undefined,
): Promise<ControlPlaneResult<ManifestShowData>> {
  return withDatabase("manifest.show", databaseUrlFlag, async (sql) => {
    const found = await new PostgresManifestRegistry(sql).find(manifestId, manifestVersion);
    if (found === undefined) {
      return fail("manifest.show", [`no registered manifest ${manifestId} ${manifestVersion}`], {
        code: "NOT_FOUND",
        message: `manifest ${manifestId} ${manifestVersion} is not registered`,
      });
    }
    const components = componentCounts(found.document);
    return ok(
      "manifest.show",
      [
        `${found.identity.manifest_id} ${found.identity.manifest_version}`,
        ...describeManifest(found.document, components),
        `  registered at ${found.registeredAt}`,
      ],
      {
        manifest: { ...found.identity, registered_at: found.registeredAt },
        document: found.document,
      },
    );
  });
}

function describeManifest(
  manifest: EvaluationManifest,
  components: ManifestComponents,
): readonly string[] {
  return [
    `  schema ${manifest.schema_version} · ${manifest.formality} · ${manifest.disclosure_level}`,
    `  content ${manifest.content_hash}`,
    `  tasks ${components.tasks} · worlds ${components.worlds} · candidates ${components.candidates} · scorers ${components.scorers}`,
  ];
}

function invalidManifest(
  command: ManifestCommand,
  issues: readonly Issue[],
  filePath: string,
): ErrorResult {
  return fail(
    command,
    [
      `invalid manifest ${filePath}`,
      ...issues.map((issue) => `  ${issue.path || "/"}: ${issue.code} — ${issue.message}`),
    ],
    { code: "INVALID_MANIFEST", message: `manifest ${filePath} failed validation`, issues },
  );
}

function fileReadFailure(command: ManifestCommand, filePath: string, message: string): ErrorResult {
  return fail(command, [`cannot read ${filePath}: ${message}`], {
    code: "FILE_READ_FAILED",
    message,
  });
}

async function readJsonDocument(
  filePath: string,
): Promise<{ ok: true; document: unknown } | { ok: false; message: string }> {
  try {
    return { ok: true, document: JSON.parse(await Bun.file(filePath).text()) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}
