import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Sql } from "postgres";

export interface MigrationOutcome {
  readonly applied: readonly string[];
}

export class MigrationError extends Error {}

const MIGRATIONS_TABLE = "praxis_migrations";
const MIGRATIONS_DIRECTORY = path.resolve(import.meta.dir, "..", "..", "..", "migrations");

export async function applyMigrations(sql: Sql): Promise<MigrationOutcome> {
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
  const appliedNow: string[] = [];
  for (const migration of pendingMigrations(applied)) {
    await sql.begin(async (transaction) => {
      await transaction.unsafe(migration.sql);
      await transaction`INSERT INTO ${sql(MIGRATIONS_TABLE)} (id, checksum) VALUES (${migration.id}, ${migration.checksum})`;
    });
    appliedNow.push(migration.id);
  }
  return { applied: appliedNow };
}

function pendingMigrations(
  applied: ReadonlyMap<string, string>,
): readonly { id: string; checksum: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIRECTORY)
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => {
      const sql = readFileSync(path.join(MIGRATIONS_DIRECTORY, file), "utf8");
      return {
        id: file.replace(/\.sql$/, ""),
        checksum: createHash("sha256").update(sql, "utf8").digest("hex"),
        sql,
      };
    })
    .filter((migration) => {
      const known = applied.get(migration.id);
      if (known === undefined) {
        return true;
      }
      if (known !== migration.checksum) {
        throw new MigrationError(
          `migration ${migration.id} was already applied with checksum ${known} but the file now hashes to ${migration.checksum}`,
        );
      }
      return false;
    });
}
