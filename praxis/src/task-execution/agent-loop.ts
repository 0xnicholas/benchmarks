// Loop lifecycle mechanics adapted from tokencamp-benchmarks@6c83789f2f7378dd94eaa47b6c3057c9929fea80
// (src/core/agent/loop.ts: turn budget, sequential tool calls with results fed back in order as tool
// messages, and closing every attempt scope on transport failure).
// Task policy, context policy, tool permissions, budgets and statuses are Praxis-specific and come
// from the manifest.

import type { AttemptBudget, ContextPolicy } from "../evaluation-definition/manifest/types";
import {
  ModelTransportError,
  type ModelAdapter,
  type ModelMessage,
  type ModelResponse,
  type ModelUsage,
  type TransportFailureClass,
} from "./model-adapter";
import type { ToolExecutionRecord, ToolGateway } from "./tool-gateway";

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
    readonly usage?: ModelUsage | null;
  } | null;
}

export interface AgentLoopInput {
  readonly model_id: string;
  readonly task_prompt: string;
  readonly context_policy: ContextPolicy;
  readonly budget: AttemptBudget;
  readonly adapter: ModelAdapter;
  readonly tool_gateway?: ToolGateway;
  readonly on_model_call: (record: LoopModelCallRecord) => Promise<string>;
  readonly on_tool_call?: (record: ToolExecutionRecord) => Promise<void>;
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
        ...(input.tool_gateway !== undefined && input.tool_gateway.tools.length > 0
          ? { tools: input.tool_gateway.tools }
          : {}),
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
            usage: error.usage,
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

    const modelCallId = await input.on_model_call({
      turn_number: turn,
      request_messages: prepared.messages,
      response,
      error: null,
    });
    if (response.usage !== null) {
      const inputTokens = Number.isFinite(response.usage.input_tokens)
        ? Math.max(0, response.usage.input_tokens)
        : 0;
      const outputTokens = Number.isFinite(response.usage.output_tokens)
        ? Math.max(0, response.usage.output_tokens)
        : 0;
      billedTokens += inputTokens + outputTokens;
    }

    const requestedTools = response.tool_calls ?? [];
    if (requestedTools.length > 0 && input.tool_gateway === undefined) {
      return {
        status: "failed",
        stop_reason: "adapter_error",
        failure: {
          kind: "adapter_error",
          message: "model requested tool calls but no ToolGateway is configured for the attempt",
        },
      };
    }

    const assistantToolCalls = requestedTools.map((call) => ({
      id: call.id,
      name: call.name,
      arguments: structuredClone(call.arguments),
      ...(call.version !== undefined ? { version: call.version } : {}),
    }));
    working.push({
      role: "assistant",
      content: response.content,
      ...(assistantToolCalls.length > 0 ? { tool_calls: assistantToolCalls } : {}),
    });

    for (const call of requestedTools) {
      const outcome = await input.tool_gateway!.execute({
        tool_call_id: call.id,
        name: call.name,
        arguments: call.arguments,
        turn_number: turn,
        model_call_id: modelCallId,
        ...(call.version !== undefined ? { version: call.version } : {}),
      });
      await input.on_tool_call?.(outcome);
      working.push({
        role: "tool",
        tool_call_id: outcome.tool_call_id,
        name: outcome.name,
        content:
          outcome.status === "succeeded"
            ? JSON.stringify({ ok: true, output: outcome.output })
            : JSON.stringify({ ok: false, error: outcome.error }),
      });
    }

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
  const copy = messages.map((message) => structuredClone(message));
  if (estimateTokens(copy) <= policy.max_input_tokens) {
    return { messages: copy };
  }
  if (policy.strategy === "fail_on_overflow") {
    return { overflow: true };
  }
  while (copy.length > 1 && estimateTokens(copy) > policy.max_input_tokens) {
    copy.splice(1, dropGroupLength(copy, 1));
  }
  return estimateTokens(copy) <= policy.max_input_tokens ? { messages: copy } : { overflow: true };
}

function dropGroupLength(messages: readonly ModelMessage[], index: number): number {
  const head = messages[index]!;
  if (head.role === "assistant" && head.tool_calls !== undefined && head.tool_calls.length > 0) {
    let end = index + 1;
    while (end < messages.length && messages[end]!.role === "tool") end += 1;
    return end - index;
  }
  if (head.role === "tool") {
    let end = index;
    while (end < messages.length && messages[end]!.role === "tool") end += 1;
    return end - index;
  }
  return 1;
}

function estimateTokens(messages: readonly ModelMessage[]): number {
  return messages.reduce(
    (total, message) =>
      total +
      Math.ceil(
        (message.content.length +
          (message.tool_calls === undefined ? 0 : JSON.stringify(message.tool_calls).length)) /
          4,
      ),
    0,
  );
}
