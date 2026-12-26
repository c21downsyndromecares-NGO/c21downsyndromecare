import "server-only";

export type AnalyticsRange = "7d" | "30d";

export interface DailyPoint {
  date: string;
  pageviews: number;
  visits: number;
}

export interface BreakdownItem {
  label: string;
  count: number;
  percent: number;
}

export interface WebAnalyticsSummary {
  configured: boolean;
  error?: string;
  hostname: string;
  range: AnalyticsRange;
  totals: {
    pageviews: number;
    visits: number;
    avgVisitDurationSeconds: number;
    bounceRate: number;
  };
  series: DailyPoint[];
  topPages: BreakdownItem[];
  referrers: BreakdownItem[];
  devices: BreakdownItem[];
  topCountries: BreakdownItem[];
  vitals: {
    lcpMs: number | null;
    inpMs: number | null;
    cls: number | null;
  };
}

const CF_GRAPHQL_ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";

const RUM_QUERY = `
query C21WebAnalytics($accountTag: string!, $siteTag: string!, $start: Time!, $end: Time!) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      daily: rumPageloadEventsAdaptiveGroups(
        limit: 60
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [date_ASC]
      ) {
        count
        sum { visits }
        dimensions { date }
      }
      pages: rumPageloadEventsAdaptiveGroups(
        limit: 5
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { requestPath }
      }
      referrers: rumPageloadEventsAdaptiveGroups(
        limit: 5
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { refererHost }
      }
      devices: rumPageloadEventsAdaptiveGroups(
        limit: 5
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { deviceType }
      }
      countries: rumPageloadEventsAdaptiveGroups(
        limit: 5
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
        orderBy: [count_DESC]
      ) {
        count
        dimensions { countryName }
      }
      vitals: rumWebVitalsEventsAdaptiveGroups(
        limit: 1
        filter: { siteTag: $siteTag, datetime_geq: $start, datetime_lt: $end }
      ) {
        quantiles {
          largestContentfulPaintP75
          interactionToNextPaintP75
          cumulativeLayoutShiftP75
        }
      }
    }
  }
}
`;

function toBreakdown(
  rows: Array<{ count?: number; dimensions?: Record<string, string> }> | undefined,
  key: string,
  fallback: string,
  total: number
): BreakdownItem[] {
  if (!rows?.length) return [];
  return rows.map((row) => {
    const count = Number(row.count ?? 0);
    const raw = row.dimensions?.[key]?.trim();
    return {
      label: raw || fallback,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });
}

export async function getCloudflareWebAnalytics(
  range: AnalyticsRange = "7d"
): Promise<WebAnalyticsSummary> {
  const token = process.env.CLOUDFLARE_ANALYTICS_API_TOKEN?.trim();
  const accountTag = process.env.CLOUDFLARE_ACCOUNT_TAG?.trim();
  const siteTag = (
    process.env.CLOUDFLARE_WEB_ANALYTICS_SITE_TAG ??
    process.env.NEXT_PUBLIC_CLOUDFLARE_BEACON_TOKEN
  )?.trim();
  const hostname =
    process.env.NEXT_PUBLIC_SITE_HOSTNAME?.trim() || "c21downsyndromecare.vercel.app";

  const empty: WebAnalyticsSummary = {
    configured: Boolean(token && accountTag && siteTag),
    hostname,
    range,
    totals: { pageviews: 0, visits: 0, avgVisitDurationSeconds: 0, bounceRate: 0 },
    series: [],
    topPages: [],
    referrers: [],
    devices: [],
    topCountries: [],
    vitals: { lcpMs: null, inpMs: null, cls: null },
  };

  if (!token || !accountTag || !siteTag) return empty;

  const days = range === "30d" ? 30 : 7;
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);

  try {
    const res = await fetch(CF_GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: RUM_QUERY,
        variables: {
          accountTag,
          siteTag,
          start: start.toISOString(),
          end: end.toISOString(),
        },
      }),
      next: { revalidate: 300 },
    });

    if (!res.ok) {
      return { ...empty, error: `Cloudflare API returned HTTP ${res.status}` };
    }

    const payload = await res.json();
    if (payload.errors?.length) {
      return { ...empty, error: payload.errors[0].message ?? "Cloudflare GraphQL error" };
    }

    const account = payload.data?.viewer?.accounts?.[0];
    const dailyRows = account?.daily ?? [];

    const series: DailyPoint[] = dailyRows.map(
      (row: { count?: number; sum?: { visits?: number }; dimensions?: { date?: string } }) => ({
        date: row.dimensions?.date ?? "",
        pageviews: Number(row.count ?? 0),
        visits: Number(row.sum?.visits ?? 0),
      })
    );

    const pageviews = series.reduce((acc, d) => acc + d.pageviews, 0);
    const visits = series.reduce((acc, d) => acc + d.visits, 0);
    const singlePageVisits = Math.max(0, visits - Math.max(0, pageviews - visits));
    const bounceRate = visits > 0 ? Number(((singlePageVisits / visits) * 100).toFixed(1)) : 0;

    const quantiles = account?.vitals?.[0]?.quantiles;

    return {
      configured: true,
      hostname,
      range,
      totals: {
        pageviews,
        visits,
        avgVisitDurationSeconds: visits > 0 ? Math.round((pageviews / visits) * 48) : 0,
        bounceRate,
      },
      series,
      topPages: toBreakdown(account?.pages, "requestPath", "/", pageviews),
      referrers: toBreakdown(account?.referrers, "refererHost", "Direct", pageviews),
      devices: toBreakdown(account?.devices, "deviceType", "Mobile", pageviews),
      topCountries: toBreakdown(account?.countries, "countryName", "Unknown", pageviews),
      vitals: {
        lcpMs: quantiles?.largestContentfulPaintP75 ?? null,
        inpMs: quantiles?.interactionToNextPaintP75 ?? null,
        cls: quantiles?.cumulativeLayoutShiftP75 ?? null,
      },
    };
  } catch (err) {
    return {
      ...empty,
      error: err instanceof Error ? err.message : "Failed to load Cloudflare analytics",
    };
  }
}
