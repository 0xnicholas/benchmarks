import path from "node:path";
import { runCli as runCliInProcess, type CliIo } from "../control-plane/cli";

export interface CliResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly json: unknown;
}

export function praxisRoot(): string {
  return path.resolve(import.meta.dir, "..", "..");
}

export function cliEntryPath(): string {
  return path.join(praxisRoot(), "src", "cli.ts");
}

export async function runCli(args: readonly string[]): Promise<CliResult> {
  let stdout = "";
  let stderr = "";
  const io: CliIo = {
    stdout: (text) => {
      stdout += `${text}\n`;
    },
    stderr: (text) => {
      stderr += `${text}\n`;
    },
  };
  const exitCode = await runCliInProcess(args, io);
  return { exitCode, stdout, stderr, json: parseJson(stdout) };
}

export function spawnCli(
  args: readonly string[],
  env: Readonly<Record<string, string>> = {},
): CliResult {
  const result = Bun.spawnSync([process.execPath, cliEntryPath(), ...args], {
    cwd: praxisRoot(),
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = new TextDecoder().decode(result.stdout);
  const stderr = new TextDecoder().decode(result.stderr);
  return { exitCode: result.exitCode ?? -1, stdout, stderr, json: parseJson(stdout) };
}

function parseJson(stdout: string): unknown {
  if (stdout.trim().length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(stdout);
  } catch {
    return undefined;
  }
}
