import postgres, { type Sql } from "postgres";

export class DatabaseConfigurationError extends Error {}

export function resolveDatabaseUrl(flagValue: string | undefined): string {
  const url = flagValue ?? process.env.PRAXIS_DATABASE_URL;
  if (url === undefined || url.trim().length === 0) {
    throw new DatabaseConfigurationError(
      "no database configured: pass --database-url or set PRAXIS_DATABASE_URL",
    );
  }
  return url;
}

export function openPostgres(databaseUrl: string): Sql {
  return postgres(databaseUrl, { max: 1, onnotice: () => {} });
}
