import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { artifactStoreContract } from "./artifact-store.contract";
import { LocalArtifactStore } from "./artifact-store";

const roots: string[] = [];

artifactStoreContract(
  "LocalArtifactStore",
  () => {
    const rootDir = mkdtempSync(path.join(tmpdir(), "praxis-cas-"));
    roots.push(rootDir);
    return new LocalArtifactStore(rootDir);
  },
  () => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
