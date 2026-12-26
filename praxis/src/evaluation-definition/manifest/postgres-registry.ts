import type { JSONValue, Sql } from "postgres";
import type { EvaluationManifest, ManifestIdentity } from "./types";

export type RegistrationOutcome =
  | { readonly status: "registered" }
  | { readonly status: "already_registered" }
  | { readonly status: "conflict"; readonly registeredContentHash: string };

export interface RegisteredManifest {
  readonly identity: ManifestIdentity;
  readonly document: EvaluationManifest;
  readonly registeredAt: string;
}

interface ManifestRow {
  readonly manifest_id: string;
  readonly manifest_version: string;
  readonly schema_version: number;
  readonly formality: EvaluationManifest["formality"];
  readonly disclosure_level: EvaluationManifest["disclosure_level"];
  readonly content_hash: string;
  readonly document: EvaluationManifest;
  readonly registered_at: Date | string;
}

const manifestJson = (manifest: EvaluationManifest): JSONValue => manifest as unknown as JSONValue;

export class PostgresManifestRegistry {
  private readonly sql: Sql;

  constructor(sql: Sql) {
    this.sql = sql;
  }

  async register(manifest: EvaluationManifest): Promise<RegistrationOutcome> {
    const inserted = await this.sql`
      INSERT INTO evaluation_manifests (
        manifest_id, manifest_version, schema_version, formality, disclosure_level, content_hash, document
      ) VALUES (
        ${manifest.manifest_id},
        ${manifest.manifest_version},
        ${manifest.schema_version},
        ${manifest.formality},
        ${manifest.disclosure_level},
        ${manifest.content_hash},
        ${this.sql.json(manifestJson(manifest))}
      )
      ON CONFLICT (manifest_id, manifest_version) DO NOTHING
      RETURNING content_hash`;
    if (inserted.length > 0) {
      return { status: "registered" };
    }
    const [existing] = await this.sql<{ content_hash: string }[]>`
      SELECT content_hash FROM evaluation_manifests
      WHERE manifest_id = ${manifest.manifest_id} AND manifest_version = ${manifest.manifest_version}`;
    if (existing === undefined) {
      throw new Error(
        `manifest ${manifest.manifest_id} ${manifest.manifest_version} vanished between insert and lookup`,
      );
    }
    return existing.content_hash === manifest.content_hash
      ? { status: "already_registered" }
      : { status: "conflict", registeredContentHash: existing.content_hash };
  }

  async find(manifestId: string, manifestVersion: string): Promise<RegisteredManifest | undefined> {
    const [row] = await this.sql<ManifestRow[]>`
      SELECT manifest_id, manifest_version, schema_version, formality, disclosure_level, content_hash, document, registered_at
      FROM evaluation_manifests
      WHERE manifest_id = ${manifestId} AND manifest_version = ${manifestVersion}`;
    if (row === undefined) {
      return undefined;
    }
    return {
      identity: {
        manifest_id: row.manifest_id,
        manifest_version: row.manifest_version,
        schema_version: row.schema_version,
        formality: row.formality,
        disclosure_level: row.disclosure_level,
        content_hash: row.content_hash,
      },
      document: row.document,
      registeredAt: new Date(row.registered_at).toISOString(),
    };
  }
}
