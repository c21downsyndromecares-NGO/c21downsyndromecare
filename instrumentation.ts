import { reportCodebaseError } from "@/lib/error-reporter";

export function onRequestError(
  error: unknown,
  request: { path?: string; method?: string; headers?: Headers },
  context: { routePath?: string; routeType?: string }
) {
  const err = error instanceof Error ? error : new Error(String(error));
  const digest = (error as Error & { digest?: string }).digest;
  if (digest === "NEXT_NOT_FOUND" || digest === "NEXT_REDIRECT") return;
  if (err.message.includes("NEXT_NOT_FOUND") || err.message.includes("NEXT_REDIRECT")) return;
  void reportCodebaseError({
    route: context.routePath || request.path || "unknown",
    message: err.message,
    digest,
    stack: err.stack,
    source: "server",
  });
}
