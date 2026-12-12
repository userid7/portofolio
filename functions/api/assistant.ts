import { handleAssistant, type AssistantEnv } from "@/lib/assistant/handler";

interface Env extends AssistantEnv {
  readonly KV?: KVNamespace;
}

export const onRequestPost: PagesFunction<Env> = (context) =>
  handleAssistant(context.request, context.env, {
    // Wrapped: workerd throws "Illegal invocation" when fetch is called as a method of deps.
    fetch: (input, init) => fetch(input, init),
    kv: context.env.KV,
    now: Date.now,
    waitUntil: context.waitUntil.bind(context),
  });

export const onRequest: PagesFunction<Env> = () =>
  new Response(
    JSON.stringify({ code: "bad_request", message: "Method not allowed." }),
    {
      status: 405,
      headers: {
        Allow: "POST",
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    },
  );
