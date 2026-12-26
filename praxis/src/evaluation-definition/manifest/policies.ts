import { hashedComponents } from "./components";
import type { Issue } from "./issues";
import type { DisclosureLevel, EvaluationManifest } from "./types";

const DISCLOSURE_RESTRICTION: Record<DisclosureLevel, number> = {
  public: 0,
  controlled: 1,
  internal: 2,
};

export const FORMAL_BUDGET = {
  max_model_turns: 60,
  max_tool_calls: 200,
  max_billed_tokens: 3_000_000,
  max_wall_clock_seconds: 3600,
  max_standardized_cost_usd: 250,
} as const;

export const FORMAL_TIMEOUTS = { model_call_seconds: 600, tool_call_seconds: 600 } as const;

export const FORMAL_RETRY_POLICY = {
  max_attempts: 2,
  retryable_failures: ["rate_limit", "server_error", "network_interruption", "model_timeout"],
} as const;

export function checkDisclosureLevels(manifest: EvaluationManifest): readonly Issue[] {
  const manifestLevel = DISCLOSURE_RESTRICTION[manifest.disclosure_level];
  return hashedComponents(manifest)
    .filter((entry) => DISCLOSURE_RESTRICTION[entry.component.disclosure_level] > manifestLevel)
    .map((entry) => ({
      code: "DISCLOSURE_CONFLICT",
      path: `${entry.path}/disclosure_level`,
      message: `${entry.component.disclosure_level} material cannot sit in a ${manifest.disclosure_level} manifest`,
    }));
}

export function checkFormality(manifest: EvaluationManifest): readonly Issue[] {
  if (manifest.formality !== "formal") {
    return [];
  }
  const issues: Issue[] = [];
  if (manifest.task_set.formality !== "formal") {
    issues.push({
      code: "FORMALITY_CONFLICT",
      path: "/task_set/formality",
      message: "formal manifest cannot hold an informal task set",
    });
  }
  manifest.candidates.forEach((candidate, index) => {
    if (candidate.formality !== "formal") {
      issues.push({
        code: "FORMALITY_CONFLICT",
        path: `/candidates/${index}/formality`,
        message: `formal manifest cannot hold informal candidate ${JSON.stringify(candidate.candidate_id)}`,
      });
    }
    if (candidate.adapter.kind === "fake") {
      issues.push({
        code: "FORMALITY_CONFLICT",
        path: `/candidates/${index}/adapter/kind`,
        message: `formal manifest cannot hold fake adapter for candidate ${JSON.stringify(candidate.candidate_id)}`,
      });
    }
  });
  return issues;
}

export function checkFormalConfiguration(manifest: EvaluationManifest): readonly Issue[] {
  if (manifest.formality !== "formal") {
    return [];
  }
  const { budget, timeouts, retry_policy } = manifest.common_config;
  return [
    ...exactNumbers("/common_config/budget", budget, FORMAL_BUDGET),
    ...exactNumbers("/common_config/timeouts", timeouts, FORMAL_TIMEOUTS),
    ...exactNumbers("/common_config/retry_policy", retry_policy, {
      max_attempts: FORMAL_RETRY_POLICY.max_attempts,
    }),
    ...sameMembers(
      "/common_config/retry_policy/retryable_failures",
      retry_policy.retryable_failures,
      FORMAL_RETRY_POLICY.retryable_failures,
    ),
  ];
}

function exactNumbers(
  path: string,
  actual: object,
  expected: Readonly<Record<string, number>>,
): readonly Issue[] {
  const values = actual as Record<string, unknown>;
  return Object.entries(expected)
    .filter(([key, value]) => values[key] !== value)
    .map(([key, value]) => ({
      code: "FORMAL_CONFIG_VIOLATION",
      path: `${path}/${key}`,
      message: `formal manifests freeze ${key} at ${value}, got ${JSON.stringify(values[key])}`,
    }));
}

function sameMembers(
  path: string,
  actual: readonly string[],
  expected: readonly string[],
): readonly Issue[] {
  const actualSet = new Set(actual);
  const expectedSet = new Set(expected);
  const same =
    actualSet.size === expectedSet.size && [...expectedSet].every((value) => actualSet.has(value));
  return same
    ? []
    : [
        {
          code: "FORMAL_CONFIG_VIOLATION",
          path,
          message: `formal manifests retry exactly ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
        },
      ];
}
