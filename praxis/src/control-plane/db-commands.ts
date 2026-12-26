import { applyMigrations } from "../platform/postgres/migrate";
import { withDatabase } from "./database";

export async function migrateDatabase(databaseUrlFlag: string | undefined) {
  return withDatabase("db.migrate", databaseUrlFlag, async (sql) => {
    const outcome = await applyMigrations(sql);
    return {
      ok: true as const,
      command: "db.migrate" as const,
      summary: [
        outcome.applied.length === 0
          ? "database schema is up to date"
          : `applied ${outcome.applied.join(", ")}`,
        `  ${outcome.applied.length} applied · ${outcome.pending} pending`,
      ],
      data: outcome,
    };
  });
}
