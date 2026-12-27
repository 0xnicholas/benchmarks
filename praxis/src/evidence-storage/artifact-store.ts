import { createHash } from "node:crypto";
import { access, mkdir, open, readFile } from "node:fs/promises";
import path from "node:path";

const SHA256_PATTERN = /^sha256:([0-9a-f]{64})$/;

export interface ArtifactObjectInfo {
  readonly sha256: string;
  readonly size_bytes: number;
}

export interface ArtifactStore {
  put(content: Uint8Array): Promise<ArtifactObjectInfo>;
  get(sha256: string): Promise<Uint8Array | undefined>;
  has(sha256: string): Promise<boolean>;
}

export function sha256OfBytes(content: Uint8Array): string {
  return `sha256:${createHash("sha256").update(content).digest("hex")}`;
}

export function isSha256Digest(value: unknown): value is string {
  return typeof value === "string" && SHA256_PATTERN.test(value);
}

function digestHex(sha256: string): string {
  const match = SHA256_PATTERN.exec(sha256);
  if (match === null) {
    throw new Error(`invalid sha256 artifact identifier: ${JSON.stringify(sha256)}`);
  }
  return match[1]!;
}

export class LocalArtifactStore implements ArtifactStore {
  readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  pathFor(sha256: string): string {
    const hex = digestHex(sha256);
    return path.join(this.rootDir, "objects", hex.slice(0, 2), hex.slice(2));
  }

  async put(content: Uint8Array): Promise<ArtifactObjectInfo> {
    const sha256 = sha256OfBytes(content);
    const target = this.pathFor(sha256);
    await mkdir(path.dirname(target), { recursive: true });

    let handle;
    try {
      handle = await open(target, "wx");
    } catch (error) {
      if ((error as { code?: unknown }).code === "EEXIST") {
        await this.assertExistingMatches(target, sha256);
        return { sha256, size_bytes: content.byteLength };
      }
      throw error;
    }

    try {
      await handle.writeFile(content);
    } finally {
      await handle.close();
    }
    return { sha256, size_bytes: content.byteLength };
  }

  async get(sha256: string): Promise<Uint8Array | undefined> {
    const target = this.pathFor(sha256);
    try {
      return await readFile(target);
    } catch (error) {
      if ((error as { code?: unknown }).code === "ENOENT") {
        return undefined;
      }
      throw error;
    }
  }

  async has(sha256: string): Promise<boolean> {
    const target = this.pathFor(sha256);
    try {
      await access(target);
      return true;
    } catch (error) {
      if ((error as { code?: unknown }).code === "ENOENT") {
        return false;
      }
      throw error;
    }
  }

  private async assertExistingMatches(target: string, sha256: string): Promise<void> {
    const existing = await readFile(target);
    if (sha256OfBytes(existing) !== sha256) {
      throw new Error(`existing immutable artifact does not match its content address: ${target}`);
    }
  }
}
