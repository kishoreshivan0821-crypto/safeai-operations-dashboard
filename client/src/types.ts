export interface ServiceRow {
  service: string;
  records: number;
  requests: number;
  errors: number;
  errorRate: number;
  averageP95Ms: number | null;
  maxP95Ms: number | null;
  costUsd: number;
}

export interface ServiceSignal {
  service: string;
  baselineDays: number;
  recentDays: number;
  baselineP95: number | null;
  recentP95: number | null;
  baselineErrorRate: number | null;
  recentErrorRate: number | null;
  latencyElevated: boolean;
  errorsElevated: boolean;
}

export interface DashboardData {
  filters: { service: string | null; from: string | null; to: string | null; region: string | null };
  summary: { records: number; totalRequests: number; totalErrors: number; errorRate: number; totalCostUsd: number };
  services: ServiceRow[];
  records: { date: string; service: string; serviceKey: string; region: string; requests: number; errors: number; p95_ms: number | null; cost_usd: number }[];
  serviceNames: string[];
  regions: string[];
  serviceSignals: ServiceSignal[];
  dataQuality: {
    sourceRecords: number;
    uniqueRecords: number;
    duplicateCopiesExcluded: number;
    duplicates: { date: string; service: string; region: string; copies: number; excludedCopies: number }[];
    namingVariants: { canonical: string; sourceNames: string[] }[];
    missingP95: { date: string; service: string; region: string }[];
    negativeCosts: { date: string; service: string; costUsd: number }[];
  };
  namingVariantsInView: { canonical: string; sourceNames: string[] }[];
}
