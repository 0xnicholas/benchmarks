import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll } from "bun:test";

const STARTUP_TIMEOUT_MS = 120_000;

interface Cluster {
  readonly root: string;
  readonly data: string;
  readonly log: string;
  readonly url: string;
}

let cluster: Cluster | undefined;
let previousDatabaseUrl: string | undefined;

export function postgresBinariesAvailable(): boolean {
  return ["initdb", "pg_ctl"].every(
    (binary) => spawnSync(binary, ["--version"], { stdio: "ignore" }).status === 0,
  );
}

export function temporaryPostgres(): void {
  beforeAll(async () => {
    const root = mkdtempSync(path.join(tmpdir(), "praxis-pg-"));
    const data = path.join(root, "data");
    const log = path.join(root, "postgres.log");
    run("initdb", ["-D", data, "-A", "trust", "-U", "postgres", "--no-locale", "-E", "UTF8"], log);
    const port = await reservePort();
    run(
      "pg_ctl",
      [
        "-D",
        data,
        "-l",
        log,
        "-o",
        `-p ${port} -c listen_addresses=127.0.0.1 -k ${root}`,
        "-w",
        "-t",
        String(STARTUP_TIMEOUT_MS / 1000),
        "start",
      ],
      log,
    );
    cluster = { root, data, log, url: `postgres://postgres@127.0.0.1:${port}/postgres` };
    previousDatabaseUrl = process.env.PRAXIS_DATABASE_URL;
    process.env.PRAXIS_DATABASE_URL = cluster.url;
  }, STARTUP_TIMEOUT_MS);

  afterAll(async () => {
    process.env.PRAXIS_DATABASE_URL = previousDatabaseUrl;
    if (previousDatabaseUrl === undefined) {
      delete process.env.PRAXIS_DATABASE_URL;
    }
    if (cluster) {
      spawnSync("pg_ctl", ["-D", cluster.data, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
      rmSync(cluster.root, { recursive: true, force: true });
      cluster = undefined;
    }
  }, STARTUP_TIMEOUT_MS);
}

export function temporaryPostgresUrl(): string {
  if (cluster === undefined) {
    throw new Error("temporaryPostgres() has not started a cluster in this test file");
  }
  return cluster.url;
}

function run(command: string, args: readonly string[], log: string): void {
  const options: SpawnSyncOptions = { encoding: "utf8", stdio: "pipe" };
  const result = spawnSync(command, args, options);
  if (result.status !== 0) {
    const details = [result.stdout, result.stderr].filter(Boolean).join("\n");
    throw new Error(
      `${command} ${args.join(" ")} failed with exit code ${result.status}\n${details}\n--- ${log} ---\n${readLog(log)}`,
    );
  }
}

function readLog(log: string): string {
  try {
    return readFileSync(log, "utf8");
  } catch {
    return "(no log yet)";
  }
}

function reservePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}
