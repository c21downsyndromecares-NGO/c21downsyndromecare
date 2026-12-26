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
