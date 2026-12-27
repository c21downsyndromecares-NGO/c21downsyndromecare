import { existsSync } from "node:fs";

export interface HealthCheck {
  status: "healthy" | "warning" | "error";
  message: string;
  details?: string[];
}

export interface SiteHealthStatus {
  timestamp: Date;
  overall: "healthy" | "degraded" | "unhealthy";
  checks: Record<string, HealthCheck>;
}

async function checkEnvVars(): Promise<HealthCheck> {
  const required = [
    "NEXT_PUBLIC_SITE_URL",
    "CLOUDFLARE_ANALYTICS_API_TOKEN",
    "CLOUDFLARE_ACCOUNT_TAG",
    "CLOUDFLARE_WEB_ANALYTICS_SITE_TAG",
    "RESEND_API_KEY",
    "RESEND_WEBHOOK_SECRET",
    "RESEND_FROM_DONATIONS",
    "INBOUND_FORWARD_TO",
    "PAYSTACK_SECRET_KEY",
  ];

  const missing = required.filter((v) => !process.env[v]?.trim());

  if (missing.length === 0) {
    return { status: "healthy", message: "All required environment variables are set" };
  }

  return {
    status: missing.length > 3 ? "error" : "warning",
    message: `Missing ${missing.length} environment variable${missing.length !== 1 ? "s" : ""}`,
    details: missing,
  };
}

async function checkCloudflareAnalytics(): Promise<HealthCheck> {
  const token = process.env.CLOUDFLARE_ANALYTICS_API_TOKEN?.trim();
  const accountTag = process.env.CLOUDFLARE_ACCOUNT_TAG?.trim();
  const siteTag = process.env.CLOUDFLARE_WEB_ANALYTICS_SITE_TAG?.trim();

  if (!token || !accountTag || !siteTag) {
    return { status: "warning", message: "Cloudflare analytics not configured" };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: "query C21Account($accountTag: String!) { viewer { accounts(filter: { accountTag: $accountTag }) { accountTag } } }",
        variables: { accountTag },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      return {
        status: "error",
        message: `Cloudflare API error: HTTP ${res.status}`,
      };
    }

    const payload = await res.json();
    if (payload.errors?.length) {
      return {
        status: "error",
        message: `Cloudflare GraphQL error: ${payload.errors[0].message}`,
      };
    }

    return { status: "healthy", message: "Cloudflare analytics API accessible" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return {
      status: "error",
      message: `Cloudflare analytics check failed: ${message}`,
    };
  }
}

async function checkReachability(): Promise<HealthCheck> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!siteUrl) {
    return {
      status: "warning",
      message: "NEXT_PUBLIC_SITE_URL not set",
    };
  }

  try {
    const url = new URL(siteUrl);
    if (url.protocol !== "https:") {
      return { status: "error", message: "NEXT_PUBLIC_SITE_URL must be a valid HTTPS URL" };
    }
    const routesExist = [
      "app/api/webhooks/resend-inbound/route.ts",
      "app/api/webhooks/paystack/route.ts",
    ].every((route) => existsSync(route));
    if (!routesExist) {
      return { status: "error", message: "Required webhook routes are missing" };
    }
    return { status: "healthy", message: "HTTPS site URL and webhook routes configured" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return {
      status: "error",
      message: `Reachability check failed: ${message}`,
    };
  }
}

export async function getSiteHealth(): Promise<SiteHealthStatus> {
  const checks = await Promise.all([
    checkEnvVars().then((c) => ({ key: "environment", check: c })),
    checkCloudflareAnalytics().then((c) => ({ key: "cloudflare_analytics", check: c })),
    checkReachability().then((c) => ({ key: "reachability", check: c })),
  ]);

  const checksRecord = checks.reduce(
    (acc, { key, check }) => {
      acc[key] = check;
      return acc;
    },
    {} as Record<string, HealthCheck>
  );

  const hasError = Object.values(checksRecord).some((c) => c.status === "error");
  const hasDegraded = Object.values(checksRecord).some((c) => c.status === "warning");

  return {
    timestamp: new Date(),
    overall: hasError ? "unhealthy" : hasDegraded ? "degraded" : "healthy",
    checks: checksRecord,
  };
}
