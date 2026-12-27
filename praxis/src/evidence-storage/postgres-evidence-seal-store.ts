import type { Sql } from "postgres";
import { PostgresRunStore } from "../execution-orchestration/run/postgres-run-store";
import type { SealRecord } from "./run-evidence";

interface SealRow {
  readonly run_id: string;
  readonly schema_version: number;
  readonly manifest_sha256: string;
  readonly events_sha256: string;
  readonly trace_sha256: string;
  readonly sealed_at: Date | string;
}

export class PostgresEvidenceSealStore {
  readonly #sql: Sql;

  constructor(sql: Sql) {
    this.#sql = sql;
  }

  async find(runId: string): Promise<SealRecord | undefined> {
    const [row] = await this.#sql<SealRow[]>`
      SELECT * FROM run_evidence_seals WHERE run_id = ${runId}`;
    return row === undefined ? undefined : toRecord(row);
  }

  async insertIfAbsent(record: SealRecord): Promise<{ record: SealRecord; inserted: boolean }> {
    return this.#sql.begin(async (tx) => {
      const rows = await tx<SealRow[]>`
        INSERT INTO run_evidence_seals (
          run_id, schema_version, manifest_sha256, events_sha256, trace_sha256, sealed_at
        ) VALUES (
          ${record.run_id}, ${record.schema_version}, ${record.manifest_sha256},
          ${record.events_sha256}, ${record.trace_sha256}, ${record.sealed_at}
        )
        ON CONFLICT (run_id) DO NOTHING
        RETURNING *`;
      if (rows.length === 0) {
        const [existing] = await tx<SealRow[]>`
          SELECT * FROM run_evidence_seals WHERE run_id = ${record.run_id}`;
        return { record: toRecord(existing!), inserted: false };
      }
      await new PostgresRunStore(this.#sql).appendRunEvent(tx, {
        run_id: record.run_id,
        attempt_id: null,
        event_type: "run.sealed",
        occurred_at: record.sealed_at,
        data: {
          schema_version: 1,
          manifest_sha256: record.manifest_sha256,
          events_sha256: record.events_sha256,
          trace_sha256: record.trace_sha256,
        },
      });
      return { record: toRecord(rows[0]!), inserted: true };
    });
  }
}

function toRecord(row: SealRow): SealRecord {
  return {
    run_id: row.run_id,
    schema_version: row.schema_version,
    manifest_sha256: row.manifest_sha256,
    events_sha256: row.events_sha256,
    trace_sha256: row.trace_sha256,
    sealed_at:
      row.sealed_at instanceof Date
        ? row.sealed_at.toISOString()
        : new Date(row.sealed_at).toISOString(),
  };
}
