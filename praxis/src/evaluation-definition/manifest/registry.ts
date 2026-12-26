import type { EvaluationManifest, ManifestIdentity } from "./types";

export type RegistrationOutcome =
  | { readonly status: "registered" }
  | { readonly status: "already_registered" }
  | { readonly status: "conflict"; readonly registeredContentHash: string };

export interface RegisteredManifest {
  readonly identity: ManifestIdentity;
  readonly document: EvaluationManifest;
  readonly registeredAt: string;
}

export interface ManifestRegistry {
  register(manifest: EvaluationManifest): Promise<RegistrationOutcome>;
  find(manifestId: string, manifestVersion: string): Promise<RegisteredManifest | undefined>;
}
