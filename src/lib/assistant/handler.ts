import {
  checkContentLength,
  checkContentType,
  checkMethod,
  checkOrigin,
  checkRegion,
  parseRequestBody,
  verifyTurnstile,
  type AssistantRequest,
  type CheckError,
} from "./checks";
import type { FetchFn } from "./gemini";
import { persistUsage, readLimits, type KvStore } from "./limits";
import { runLoop, type AssistantEvent } from "./loop";
import { fromSnapshot } from "./snapshot";

export type { KvStore };

export interface AssistantEnv {
  readonly GEMINI_API_KEY?: string;
  readonly GEMINI_BASE_URL?: string;
  readonly GEMINI_MODELS?: string;
  readonly SITE_CAP?: string;
  readonly ALLOWED_ORIGINS?: string;
  readonly TURNSTILE_SECRET?: string;
  readonly VISITOR_HMAC_SECRET?: string;
}

export interface AssistantDeps {
  readonly fetch: FetchFn;
  readonly kv?: KvStore;
  readonly now: () => number;
  readonly waitUntil: (promise: Promise<unknown>) => void;
}

const ENC = new TextEncoder();

function jsonError(e: CheckError, extraHeaders?: Record<string, string>) {
  return new Response(JSON.stringify({ code: e.code, message: e.message }), {
    status: e.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function parseConfig(env: AssistantEnv, kv?: KvStore) {
  const apiKey = env.GEMINI_API_KEY?.trim() ?? "";
  const turnstileSecret = env.TURNSTILE_SECRET?.trim() ?? "";
  const hmacSecret = env.VISITOR_HMAC_SECRET?.trim() ?? "";
  const models = (env.GEMINI_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const siteCap = Number(env.SITE_CAP);
  if (
    !apiKey ||
    !turnstileSecret ||
    !hmacSecret ||
    !kv ||
    models.length === 0 ||
    !Number.isInteger(siteCap) ||
    siteCap <= 0
  ) {
    return null;
  }
  return {
    apiKey,
    baseUrl: env.GEMINI_BASE_URL?.trim() || undefined,
    turnstileSecret,
    hmacSecret,
    kv,
    models,
    siteCap,
  };
}

/** Handle POST /api/assistant requests: validate, check limits, run loop, and stream NDJSON. */
export async function handleAssistant(
  request: AssistantRequest,
  env: AssistantEnv,
  deps: AssistantDeps,
): Promise<Response> {
  const methodErr = checkMethod(request);
  if (methodErr) return jsonError(methodErr, { Allow: "POST" });

  const pre =
    checkContentType(request) ??
    checkContentLength(request) ??
    checkOrigin(request, env.ALLOWED_ORIGINS ?? "");
  if (pre) return jsonError(pre);

  const cfg = parseConfig(env, deps.kv);
  if (!cfg) {
    return jsonError({
      status: 500,
      code: "misconfigured",
      message: "Assistant is not configured.",
    });
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return jsonError({
      status: 400,
      code: "bad_request",
      message: "Could not read request body.",
    });
  }
  const parsed = parseRequestBody(rawText);
  if (!parsed.ok) return jsonError(parsed.error);

  const regionErr = checkRegion(request);
  if (regionErr) return jsonError(regionErr);

  const remoteIp = request.headers.get("cf-connecting-ip") ?? "";
  const turnstileOk = await verifyTurnstile({
    fetch: deps.fetch,
    secret: cfg.turnstileSecret,
    token: parsed.body.turnstileToken,
    remoteIp,
    requestUrl: request.url,
  });
  if (!turnstileOk) {
    return jsonError({
      status: 403,
      code: "turnstile",
      message: "Turnstile check failed.",
    });
  }

  const lim = await readLimits({
    kv: cfg.kv,
    ip: remoteIp,
    hmacSecret: cfg.hmacSecret,
    models: cfg.models,
    siteCap: cfg.siteCap,
    nowMs: deps.now(),
  });
  if (!lim.ok) return jsonError(lim.error);

  const state = fromSnapshot(parsed.body.snapshot);
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (ev: AssistantEvent) => {
        if (!closed) controller.enqueue(ENC.encode(`${JSON.stringify(ev)}\n`));
      };
      try {
        const res = await runLoop({
          question: parsed.body.question,
          history: parsed.body.history,
          state,
          config: {
            apiKey: cfg.apiKey,
            baseUrl: cfg.baseUrl,
            models: cfg.models,
            deadModels: lim.limits.deadModels,
          },
          deps: { fetch: deps.fetch, now: deps.now },
          emit,
        });
        if (res.calls > 0 || res.quotaModels.length > 0) {
          deps.waitUntil(
            persistUsage(
              cfg.kv,
              lim.limits,
              res.calls,
              res.quotaModels,
              deps.now(),
            ),
          );
        }
      } catch {
        emit({ type: "error", code: "model_down" });
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-store, no-transform",
    },
  });
}
