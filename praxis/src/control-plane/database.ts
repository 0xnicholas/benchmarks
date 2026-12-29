import type { Sql } from "postgres";
import {
  DatabaseConfigurationError,
  openPostgres,
  resolveDatabaseUrl,
} from "../platform/postgres/connection";
import { type CommandName, type ControlPlaneResult, type ErrorResult, fail } from "./result";

type DatabaseCommand =
  | "db.migrate"
  | "manifest.register"
  | "manifest.show"
  | "plan.preview"
  | "run.start"
  | "run.show"
  | "cost.show"
  | "cost.recompute"
  | "evidence.seal"
  | "evidence.verify";

const MISSING_RELATION = "42P01";

export async function withDatabase<T>(
  command: DatabaseCommand,
  databaseUrlFlag: string | undefined,
  use: (sql: Sql) => Promise<ControlPlaneResult<T>>,
): Promise<ControlPlaneResult<T>> {
  let databaseUrl: string;
  try {
    databaseUrl = resolveDatabaseUrl(databaseUrlFlag);
  } catch (error) {
    if (error instanceof DatabaseConfigurationError) {
      return fail(command, [error.message], { code: "STORAGE_ERROR", message: error.message });
    }
    throw error;
  }
  const sql = openPostgres(databaseUrl);
  try {
    return await use(sql);
  } catch (error) {
    return storageFailure(command, error);
  } finally {
    await sql.end();
  }
}

function storageFailure(command: CommandName, error: unknown): ErrorResult {
  const message = describeStorageError(error);
  return fail(command, [`storage error: ${message}`], { code: "STORAGE_ERROR", message });
}

function describeStorageError(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const code = (error as { code?: unknown }).code;
  if (code === MISSING_RELATION) {
    return `${error.message} (run "praxis db migrate" first)`;
  }
  return typeof code === "string" ? `${code}: ${error.message}` : error.message;
}
