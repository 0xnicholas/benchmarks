import { parseArgs } from "node:util";
import { migrateDatabase } from "./db-commands";
import { registerManifestFile, showManifest, validateManifestFile } from "./manifest-commands";
import { previewRunPlan } from "./plan-commands";
import { type ControlPlaneResult, USAGE, usage } from "./result";

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const processIo: CliIo = {
  stdout: (text) => process.stdout.write(`${text}\n`),
  stderr: (text) => process.stderr.write(`${text}\n`),
};

interface ParsedArguments {
  readonly positionals: readonly string[];
  readonly format: "text" | "json";
  readonly databaseUrl: string | undefined;
  readonly version: string | undefined;
  readonly help: boolean;
}

export async function runCli(argv: readonly string[], io: CliIo = processIo): Promise<number> {
  let parsed: ParsedArguments;
  try {
    parsed = parseArguments(argv);
  } catch (error) {
    render(usage(error instanceof Error ? error.message : String(error)), "text", io);
    return 2;
  }
  if (parsed.help) {
    io.stdout(USAGE);
    return 0;
  }
  const result = await dispatch(parsed);
  render(result, parsed.format, io);
  return result.ok ? 0 : result.error.code === "USAGE" ? 2 : 1;
}

function parseArguments(argv: readonly string[]): ParsedArguments {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    strict: true,
    options: {
      format: { type: "string" },
      "database-url": { type: "string" },
      version: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  const format = values.format ?? "text";
  if (format !== "text" && format !== "json") {
    throw new Error(`--format must be text or json, got "${format}"`);
  }
  return {
    positionals,
    format,
    databaseUrl: values["database-url"],
    version: values.version,
    help: values.help ?? false,
  };
}

async function dispatch(parsed: ParsedArguments): Promise<ControlPlaneResult> {
  const [group, action, target] = parsed.positionals;
  const command = `${group ?? ""} ${action ?? ""}`.trim();
  if (command === "manifest validate") {
    return target === undefined
      ? usage("manifest validate requires a manifest file path")
      : validateManifestFile(target);
  }
  if (command === "manifest register") {
    return target === undefined
      ? usage("manifest register requires a manifest file path")
      : registerManifestFile(target, parsed.databaseUrl);
  }
  if (command === "manifest show") {
    if (target === undefined) {
      return usage("manifest show requires a manifest id");
    }
    return parsed.version === undefined
      ? usage("manifest show requires --version <manifest_version>")
      : showManifest(target, parsed.version, parsed.databaseUrl);
  }
  if (command === "plan preview") {
    if (target === undefined) {
      return usage("plan preview requires a manifest id");
    }
    return parsed.version === undefined
      ? usage("plan preview requires --version <manifest_version>")
      : previewRunPlan(target, parsed.version, parsed.databaseUrl);
  }
  if (command === "db migrate") {
    return migrateDatabase(parsed.databaseUrl);
  }
  return usage(`unknown command "${parsed.positionals.join(" ") || "(none)"}"`);
}

export function render(result: ControlPlaneResult, format: "text" | "json", io: CliIo): void {
  if (format === "json") {
    io.stdout(JSON.stringify(result, null, 2));
    return;
  }
  if (result.ok) {
    for (const line of result.summary) io.stdout(line);
    return;
  }
  for (const line of result.summary) io.stderr(line);
}
