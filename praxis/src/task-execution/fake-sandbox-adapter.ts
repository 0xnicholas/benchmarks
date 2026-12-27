import { randomUUID } from "node:crypto";
import path from "node:path";
import type {
  SandboxAdapter,
  SandboxCollection,
  SandboxCreateInput,
  SandboxDeliverable,
  SandboxResourceRecord,
  SandboxSession,
  SandboxToolSuccess,
} from "./sandbox-adapter";
import { SandboxToolError } from "./sandbox-adapter";

interface MutableWorldState {
  company: string;
  files: Record<string, string>;
  mediaTypes: Record<string, string>;
  inbox: Record<string, unknown>[];
  outbox: Record<string, unknown>[];
  records: Record<string, Record<string, Record<string, unknown>>>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new SandboxToolError("INVALID_ARGUMENTS", `${field} must be a non-empty string`);
  }
  return value;
}

function requirePath(value: unknown): string {
  if (typeof value !== "string") {
    throw new SandboxToolError("INVALID_ARGUMENTS", "path must be a string");
  }
  return normalizeWorldPath(value);
}

export function normalizeWorldPath(raw: string): string {
  if (raw.trim().length === 0 || raw.includes("\0") || raw.includes("\\") || raw.startsWith("/")) {
    throw new SandboxToolError(
      "INVALID_PATH",
      `invalid world-relative path ${JSON.stringify(raw)}`,
    );
  }
  const withoutDot = raw.replace(/^\.\//, "");
  const normalized = path.posix.normalize(withoutDot);
  if (
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized.split("/").includes("..")
  ) {
    throw new SandboxToolError("INVALID_PATH", `path escapes world root: ${JSON.stringify(raw)}`);
  }
  return normalized;
}

function inferMediaType(filePath: string): string {
  if (filePath.endsWith(".md")) return "text/markdown";
  if (filePath.endsWith(".json")) return "application/json";
  return "text/plain";
}

function initialState(snapshot: unknown): MutableWorldState {
  const doc = isRecord(snapshot) ? snapshot : {};
  const materials = isRecord(doc.materials) ? doc.materials : {};
  const files: Record<string, string> = {};
  const mediaTypes: Record<string, string> = {};

  if (Array.isArray(materials.documents)) {
    for (const item of materials.documents) {
      if (!isRecord(item) || typeof item.name !== "string") continue;
      const name = item.name;
      const body =
        typeof item.content === "string"
          ? item.content
          : typeof item.summary === "string"
            ? item.summary
            : "";
      const filePath = `documents/${name}`;
      files[filePath] = body;
      mediaTypes[filePath] = inferMediaType(filePath);
    }
  }

  if (isRecord(doc.files)) {
    for (const [key, value] of Object.entries(doc.files)) {
      if (typeof value === "string") {
        const filePath = normalizeWorldPath(key);
        files[filePath] = value;
        mediaTypes[filePath] = inferMediaType(filePath);
      }
    }
  }

  const inbox = Array.isArray(materials.inbox)
    ? materials.inbox.filter(isRecord).map((item) => structuredClone(item))
    : [];
  const records: MutableWorldState["records"] = {};
  if (isRecord(doc.records)) {
    for (const [collection, entries] of Object.entries(doc.records)) {
      if (isRecord(entries)) {
        records[collection] = structuredClone(entries as Record<string, Record<string, unknown>>);
      }
    }
  }

  return {
    company: typeof doc.company === "string" ? doc.company : "",
    files,
    mediaTypes,
    inbox,
    outbox: [],
    records,
  };
}

class FakeSandboxSession implements SandboxSession {
  readonly sandbox_id: string;
  readonly world_id: string;
  readonly snapshot_hash: string;
  readonly #state: MutableWorldState;
  readonly #startedMonotonic = performance.now();
  #disposed = false;
  #toolInvocations = 0;
  #filesCreated = 0;
  #filesUpdated = 0;
  #messagesSent = 0;
  #recordsUpdated = 0;
  #messageCounter = 0;

  constructor(input: SandboxCreateInput) {
    this.sandbox_id = `sbx_${randomUUID().replaceAll("-", "").slice(0, 24)}`;
    this.world_id = input.world.world_id;
    this.snapshot_hash = input.world.snapshot_hash;
    this.#state = initialState(input.snapshot);
  }

  async invokeTool(name: string, input: Record<string, unknown>): Promise<SandboxToolSuccess> {
    this.#assertActive();
    if (!isRecord(input)) {
      throw new SandboxToolError("INVALID_ARGUMENTS", "tool input must be a JSON object");
    }
    this.#toolInvocations += 1;

    switch (name) {
      case "list_files":
        return { output: { files: Object.keys(this.#state.files).sort() } };
      case "read_file": {
        const filePath = requirePath(input.path);
        if (!Object.hasOwn(this.#state.files, filePath)) {
          throw new SandboxToolError("FILE_NOT_FOUND", `no file at ${filePath} in fake world`);
        }
        return {
          output: { path: filePath, content: this.#state.files[filePath] },
        };
      }
      case "write_file": {
        const filePath = requirePath(input.path);
        if (typeof input.content !== "string") {
          throw new SandboxToolError("INVALID_ARGUMENTS", "content must be a string");
        }
        const existed = Object.hasOwn(this.#state.files, filePath);
        this.#state.files[filePath] = input.content;
        if (typeof input.media_type === "string" && input.media_type.length > 0) {
          this.#state.mediaTypes[filePath] = input.media_type;
        } else {
          this.#state.mediaTypes[filePath] ??= inferMediaType(filePath);
        }
        if (existed) this.#filesUpdated += 1;
        else this.#filesCreated += 1;
        return {
          output: {
            path: filePath,
            bytes: Buffer.byteLength(input.content, "utf8"),
          },
          artifacts: [
            {
              name: filePath,
              media_type: this.#state.mediaTypes[filePath]!,
              content: input.content,
            },
          ],
        };
      }
      case "read_inbox":
        return { output: { messages: structuredClone(this.#state.inbox) } };
      case "send_message": {
        const to = requireString(input.to, "to");
        const subject = requireString(input.subject, "subject");
        const body = typeof input.body === "string" ? input.body : "";
        this.#messageCounter += 1;
        const messageId = `fakemsg_${this.sandbox_id.slice(-8)}_${this.#messageCounter}`;
        this.#state.outbox.push({
          message_id: messageId,
          to,
          subject,
          body,
          origin: "fake-sandbox-outbox",
        });
        this.#messagesSent += 1;
        return {
          output: { message_id: messageId, to, subject, delivery: "in_memory_fake_outbox" },
        };
      }
      case "update_record": {
        const collection = requireString(input.collection, "collection");
        const id = requireString(input.id, "id");
        if (!isRecord(input.fields)) {
          throw new SandboxToolError("INVALID_ARGUMENTS", "fields must be a JSON object");
        }
        const bucket = (this.#state.records[collection] ??= {});
        const next = { ...bucket[id], ...structuredClone(input.fields) };
        bucket[id] = next;
        this.#recordsUpdated += 1;
        return { output: { collection, id, record: structuredClone(next) } };
      }
      case "submit_deliverable": {
        const name = requireString(input.name, "name");
        if (name.includes("/") || name.includes("\\") || name.startsWith(".")) {
          throw new SandboxToolError(
            "INVALID_PATH",
            `deliverable name must be a plain file name: ${name}`,
          );
        }
        if (typeof input.content !== "string") {
          throw new SandboxToolError("INVALID_ARGUMENTS", "content must be a string");
        }
        const filePath = `deliverables/${name}`;
        const mediaType =
          typeof input.media_type === "string" && input.media_type.length > 0
            ? input.media_type
            : inferMediaType(filePath);
        const existed = Object.hasOwn(this.#state.files, filePath);
        this.#state.files[filePath] = input.content;
        this.#state.mediaTypes[filePath] = mediaType;
        if (existed) this.#filesUpdated += 1;
        else this.#filesCreated += 1;
        return {
          output: { path: filePath, media_type: mediaType },
          artifacts: [{ name, media_type: mediaType, content: input.content }],
        };
      }
      default:
        throw new SandboxToolError("UNKNOWN_TOOL", `fake sandbox has no handler for tool ${name}`);
    }
  }

  async collect(): Promise<SandboxCollection> {
    this.#assertActive();
    const deliverables: SandboxDeliverable[] = Object.keys(this.#state.files)
      .filter(
        (filePath) =>
          filePath.startsWith("deliverables/") && filePath.length > "deliverables/".length,
      )
      .sort()
      .map((sourcePath) => ({
        name: sourcePath.slice("deliverables/".length),
        media_type: this.#state.mediaTypes[sourcePath] ?? inferMediaType(sourcePath),
        content: this.#state.files[sourcePath]!,
        source_path: sourcePath,
      }));

    const businessState: Record<string, unknown> = {
      company: this.#state.company,
      inbox: structuredClone(this.#state.inbox),
      outbox: structuredClone(this.#state.outbox),
      records: structuredClone(this.#state.records),
      files: Object.fromEntries(
        Object.keys(this.#state.files)
          .sort()
          .map((key) => [key, this.#state.files[key]!]),
      ),
    };

    const resources: SandboxResourceRecord = {
      tool_invocations: this.#toolInvocations,
      files_created: this.#filesCreated,
      files_updated: this.#filesUpdated,
      messages_sent: this.#messagesSent,
      records_updated: this.#recordsUpdated,
      duration_ms: Math.max(0, performance.now() - this.#startedMonotonic),
    };

    return { deliverables, business_state: businessState, resources };
  }

  async dispose(): Promise<void> {
    if (this.#disposed) return;
    this.#disposed = true;
    for (const key of Object.keys(this.#state.files)) delete this.#state.files[key];
    this.#state.inbox.length = 0;
    this.#state.outbox.length = 0;
    for (const key of Object.keys(this.#state.records)) delete this.#state.records[key];
  }

  #assertActive(): void {
    if (this.#disposed) {
      throw new SandboxToolError(
        "SANDBOX_DISPOSED",
        `sandbox session ${this.sandbox_id} is disposed`,
      );
    }
  }
}

export class FakeSandboxAdapter implements SandboxAdapter {
  readonly kind = "fake";

  createSession(input: SandboxCreateInput): Promise<SandboxSession> {
    return Promise.resolve(new FakeSandboxSession(input));
  }
}
