// Loop lifecycle mechanics adapted from tokencamp-benchmarks@6c83789f2f7378dd94eaa47b6c3057c9929fea80
// (src/core/agent/loop.ts: turn budget and closing every attempt scope on transport failure).
// Task policy, context policy, budgets and statuses are Praxis-specific and come from the manifest.

import type { AttemptBudget, ContextPolicy } from "../evaluation-definition/manifest/types";
import {
  ModelTransportError,
  type ModelAdapter,
  type ModelMessage,
  type ModelResponse,
  type TransportFailureClass,
} from "./model-adapter";

export interface LoopFailure {
  readonly kind: "transport_error" | "budget_exhausted" | "context_overflow" | "adapter_error";
  readonly message: string;
  readonly failure_class?: TransportFailureClass;
  readonly provider_request_id?: string | null;
  readonly budget?: string;
}

export interface AgentLoopOutcome {
  readonly status: "succeeded" | "failed";
  readonly stop_reason:
    | "model_stopped"
    | "transport_error"
    | "budget_exhausted"
    | "context_overflow"
    | "adapter_error";
  readonly failure: LoopFailure | null;
}

export interface LoopModelCallRecord {
  readonly turn_number: number;
  readonly request_messages: readonly ModelMessage[];
  readonly response: ModelResponse | null;
  readonly error: {
    readonly failure_class: TransportFailureClass;
    readonly message: string;
    readonly provider_request_id: string | null;
  } | null;
}

export interface AgentLoopInput {
  readonly model_id: string;
  readonly task_prompt: string;
  readonly context_policy: ContextPolicy;
  readonly budget: AttemptBudget;
  readonly adapter: ModelAdapter;
  readonly on_model_call: (record: LoopModelCallRecord) => Promise<void>;
}

export async function runCommonAgentLoop(input: AgentLoopInput): Promise<AgentLoopOutcome> {
  const working: ModelMessage[] = [{ role: "user", content: input.task_prompt }];
  let billedTokens = 0;
  let budgetStop: string | null = null;

  for (let turn = 1; turn <= input.budget.max_model_turns; turn += 1) {
    if (billedTokens >= input.budget.max_billed_tokens) {
      budgetStop = "max_billed_tokens";
      break;
    }
    const prepared = prepareContext(working, input.context_policy);
    if ("overflow" in prepared) {
      return {
        status: "failed",
        stop_reason: "context_overflow",
        failure: {
          kind: "context_overflow",
          message: `input exceeds frozen context policy of ${input.context_policy.max_input_tokens} tokens`,
        },
      };
    }

    let response: ModelResponse;
    try {
      response = await input.adapter.complete({
        model_id: input.model_id,
        messages: prepared.messages,
      });
    } catch (error) {
      if (error instanceof ModelTransportError) {
        await input.on_model_call({
          turn_number: turn,
          request_messages: prepared.messages,
          response: null,
          error: {
            failure_class: error.failure_class,
            message: error.message,
            provider_request_id: error.provider_request_id,
          },
        });
        return {
          status: "failed",
          stop_reason: "transport_error",
          failure: {
            kind: "transport_error",
            failure_class: error.failure_class,
            message: error.message,
            provider_request_id: error.provider_request_id,
          },
        };
      }
      return {
        status: "failed",
        stop_reason: "adapter_error",
        failure: {
          kind: "adapter_error",
          message: error instanceof Error ? error.message : String(error),
        },
      };
    }

    await input.on_model_call({
      turn_number: turn,
      request_messages: prepared.messages,
      response,
      error: null,
    });
    billedTokens += response.usage.input_tokens + response.usage.output_tokens;
    working.push({ role: "assistant", content: response.content });
    if (response.final) {
      return { status: "succeeded", stop_reason: "model_stopped", failure: null };
    }
  }

  return {
    status: "failed",
    stop_reason: "budget_exhausted",
    failure: {
      kind: "budget_exhausted",
      budget: budgetStop ?? "max_model_turns",
      message: `attempt stopped at frozen budget ${budgetStop ?? "max_model_turns"}`,
    },
  };
}

function prepareContext(
  messages: readonly ModelMessage[],
  policy: ContextPolicy,
): { messages: readonly ModelMessage[] } | { overflow: true } {
  const copy = messages.map((message) => ({ ...message }));
  if (estimateTokens(copy) <= policy.max_input_tokens) {
    return { messages: copy };
  }
  if (policy.strategy === "fail_on_overflow") {
    return { overflow: true };
  }
  while (copy.length > 1 && estimateTokens(copy) > policy.max_input_tokens) {
    copy.splice(1, 1);
  }
  return estimateTokens(copy) <= policy.max_input_tokens ? { messages: copy } : { overflow: true };
}

function estimateTokens(messages: readonly ModelMessage[]): number {
  return messages.reduce((total, message) => total + Math.ceil(message.content.length / 4), 0);
}
