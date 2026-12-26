import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Sql } from "postgres";

export interface MigrationOutcome {
  readonly applied: readonly string[];
  readonly pending: number;
}

export class MigrationError extends Error {}

const MIGRATIONS_TABLE = "praxis_migrations";
const MIGRATIONS_DIRECTORY = path.resolve(import.meta.dir, "..", "..", "..", "migrations");

export async function applyMigrations(
  sql: Sql,
  directory = MIGRATIONS_DIRECTORY,
): Promise<MigrationOutcome> {
  await sql`
    CREATE TABLE IF NOT EXISTS ${sql(MIGRATIONS_TABLE)} (
      id         text        PRIMARY KEY,
      checksum   text        NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`;
  const applied = new Map(
    (await sql`SELECT id, checksum FROM ${sql(MIGRATIONS_TABLE)}`).map((row) => [
      row.id as string,
      row.checksum as string,
    ]),
  );
  const migrations = readdirSync(directory)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((id) => ({
      id: id.replace(/\.sql$/, ""),
      sql: readFileSync(path.join(directory, id), "utf8"),
    }));

  const appliedNow: string[] = [];
  for (const migration of migrations) {
    const checksum = checksumOf(migration.sql);
    const known = applied.get(migration.id);
    if (known !== undefined) {
      if (known !== checksum) {
        throw new MigrationError(
          `migration ${migration.id} was already applied with checksum ${known} but the file now hashes to ${checksum}`,
        );
      }
      continue;
    }
    await sql.begin(async (transaction) => {
      await transaction.unsafe(migration.sql);
      await transaction`INSERT INTO ${sql(MIGRATIONS_TABLE)} (id, checksum) VALUES (${migration.id}, ${checksum})`;
    });
    appliedNow.push(migration.id);
  }
  return { applied: appliedNow, pending: 0 };
}

function checksumOf(contents: string): string {
  return createHash("sha256").update(contents, "utf8").digest("hex");
}
