import { createHash } from "node:crypto";
import Ajv2020, { type ValidateFunction } from "ajv/dist/2020.js";
import { SandboxToolError, type SandboxSession } from "./sandbox-adapter";
import type {
  AllowedTool,
  ToolArtifact,
  ToolCallInvocation,
  ToolExecutionRecord,
  ToolDefinition,
  ToolGateway,
} from "./tool-gateway";

export const FAKE_TOOL_CATALOG: readonly ToolDefinition[] = [
  {
    name: "list_files",
    version: "1.0.0",
    description: "List world-relative file paths in the sandbox world copy.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
  {
    name: "read_file",
    version: "1.0.0",
    description: "Read a text file from the sandbox world copy.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["path"],
      properties: { path: { type: "string", minLength: 1 } },
    },
  },
  {
    name: "write_file",
    version: "1.0.0",
    description:
      "Write or overwrite a world-relative file in the sandbox world copy. Files under deliverables/ are collected at attempt end.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["path", "content"],
      properties: {
        path: { type: "string", minLength: 1 },
        content: { type: "string" },
        media_type: { type: "string", minLength: 1 },
      },
    },
  },
  {
    name: "read_inbox",
    version: "1.0.0",
    description: "Read the inbox messages from the frozen world snapshot.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {},
    },
  },
  {
    name: "send_message",
    version: "1.0.0",
    description:
      "Record an outgoing message in the sandbox world's in-memory fake outbox (never sends real network traffic).",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["to", "subject", "body"],
      properties: {
        to: { type: "string", minLength: 1 },
        subject: { type: "string", minLength: 1 },
        body: { type: "string" },
      },
    },
  },
  {
    name: "update_record",
    version: "1.0.0",
    description: "Merge fields into a business record in the sandbox world copy.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["collection", "id", "fields"],
      properties: {
        collection: { type: "string", minLength: 1 },
        id: { type: "string", minLength: 1 },
        fields: { type: "object" },
      },
    },
  },
  {
    name: "submit_deliverable",
    version: "1.0.0",
    description: "Stage a named deliverable file in deliverables/ for collection at attempt end.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["name", "content"],
      properties: {
        name: { type: "string", minLength: 1 },
        content: { type: "string" },
        media_type: { type: "string", minLength: 1 },
      },
    },
  },
];

export const DEFAULT_FAKE_ALLOWED_TOOLS: readonly AllowedTool[] = FAKE_TOOL_CATALOG.map((tool) => ({
  name: tool.name,
  version: tool.version,
}));

const ajv = new Ajv2020({ strict: true, allErrors: true, ownProperties: true });
const validators = new Map<string, ValidateFunction>();
for (const tool of FAKE_TOOL_CATALOG) {
  validators.set(`${tool.name}@${tool.version}`, ajv.compile(tool.input_schema));
}

const catalogByKey = new Map(
  FAKE_TOOL_CATALOG.map((tool) => [`${tool.name}@${tool.version}`, tool]),
);

export interface FakeToolGatewayOptions {
  readonly sandbox: SandboxSession;
  readonly allowedTools: readonly AllowedTool[];
}

export class FakeToolGateway implements ToolGateway {
  readonly tools: readonly ToolDefinition[];
  readonly #sandbox: SandboxSession;
  readonly #allowedKeys: ReadonlySet<string>;
  #sequence = 0;

  constructor(options: FakeToolGatewayOptions) {
    this.#sandbox = options.sandbox;
    this.#allowedKeys = new Set(options.allowedTools.map((tool) => `${tool.name}@${tool.version}`));
    this.tools = options.allowedTools
      .map((tool) => catalogByKey.get(`${tool.name}@${tool.version}`))
      .filter((tool): tool is ToolDefinition => tool !== undefined);
  }

  async execute(invocation: ToolCallInvocation): Promise<ToolExecutionRecord> {
    const started = performance.now();
    this.#sequence += 1;
    const sequence = this.#sequence;
    const input = structuredClone(invocation.arguments);
    const firstAllowedForName = this.tools.find((tool) => tool.name === invocation.name);
    const version = invocation.version ?? firstAllowedForName?.version ?? "1.0.0";
    const key = `${invocation.name}@${version}`;
    const base = {
      tool_call_id: invocation.tool_call_id,
      name: invocation.name,
      version,
      sequence,
      turn_number: invocation.turn_number,
      model_call_id: invocation.model_call_id,
      input,
    };

    if (!this.#allowedKeys.has(key) || !catalogByKey.has(key)) {
      return {
        ...base,
        status: "denied",
        output: null,
        artifacts: [],
        error: {
          code: "TOOL_NOT_ALLOWED",
          message: `tool ${invocation.name}@${version} is not an allowed versioned fake tool in the frozen manifest`,
        },
        duration_ms: Math.max(0, performance.now() - started),
      };
    }

    const validate = validators.get(key)!;
    if (!validate(invocation.arguments)) {
      const message = (validate.errors ?? [])
        .map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`)
        .join("; ");
      return {
        ...base,
        status: "failed",
        output: null,
        artifacts: [],
        error: { code: "INVALID_ARGUMENTS", message: message || "invalid tool arguments" },
        duration_ms: Math.max(0, performance.now() - started),
      };
    }

    if (invocation.fault !== undefined) {
      return {
        ...base,
        status: "failed",
        output: null,
        artifacts: [],
        error: { code: invocation.fault.code, message: invocation.fault.message },
        duration_ms: Math.max(0, performance.now() - started),
      };
    }

    try {
      const result = await this.#sandbox.invokeTool(invocation.name, input);
      const artifacts: ToolArtifact[] = (result.artifacts ?? []).map((artifact) => ({
        name: artifact.name,
        media_type: artifact.media_type,
        content: artifact.content,
        content_sha256: `sha256:${createHash("sha256").update(artifact.content, "utf8").digest("hex")}`,
      }));
      return {
        ...base,
        status: "succeeded",
        output: result.output,
        artifacts,
        error: null,
        duration_ms: Math.max(0, performance.now() - started),
      };
    } catch (error) {
      const code = error instanceof SandboxToolError ? error.code : "TOOL_EXECUTION_ERROR";
      const message = error instanceof Error ? error.message : String(error);
      return {
        ...base,
        status: "failed",
        output: null,
        artifacts: [],
        error: { code, message },
        duration_ms: Math.max(0, performance.now() - started),
      };
    }
  }
}
