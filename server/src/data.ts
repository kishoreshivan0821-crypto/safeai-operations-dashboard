import { readFileSync } from 'node:fs';

export interface UsageRecord {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
}

export interface NormalizedRecord extends UsageRecord {
  serviceKey: string;
  errorRate: number;
}

export interface DuplicateInfo {
  date: string;
  service: string;
  region: string;
  copies: number;
  excludedCopies: number;
}

export interface DataQuality {
  sourceRecords: number;
  uniqueRecords: number;
  duplicateCopiesExcluded: number;
  duplicates: DuplicateInfo[];
  namingVariants: { canonical: string; sourceNames: string[] }[];
  missingP95: { date: string; service: string; region: string }[];
  negativeCosts: { date: string; service: string; costUsd: number }[];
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

const requiredKeys = ['date', 'service', 'region', 'requests', 'errors', 'p95_ms', 'cost_usd'];
const keyFor = (r: UsageRecord) => `${r.date}|${r.service.toLowerCase()}|${r.region}`;

function validateRecord(value: unknown, index: number): UsageRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Record ${index + 1} must be an object`);
  const r = value as Record<string, unknown>;
  for (const key of requiredKeys) if (!(key in r)) throw new Error(`Record ${index + 1} is missing ${key}`);
  const parsedDate = typeof r.date === 'string' ? new Date(`${r.date}T00:00:00Z`) : null;
  if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || Number.isNaN(parsedDate?.getTime()) || parsedDate?.toISOString().slice(0, 10) !== r.date) throw new Error(`Record ${index + 1} has an invalid date`);
  for (const key of ['service', 'region']) if (typeof r[key] !== 'string' || !r[key]) throw new Error(`Record ${index + 1} has an invalid ${key}`);
  for (const key of ['requests', 'errors', 'cost_usd']) if (typeof r[key] !== 'number' || !Number.isFinite(r[key])) throw new Error(`Record ${index + 1} has an invalid ${key}`);
  if ((r.p95_ms !== null && (typeof r.p95_ms !== 'number' || !Number.isFinite(r.p95_ms)))) throw new Error(`Record ${index + 1} has an invalid p95_ms`);
  return r as unknown as UsageRecord;
}

export function loadRecords(filePath: string): UsageRecord[] {
  const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('Usage data must be a JSON array');
  return parsed.map(validateRecord);
}

export function analyzeRecords(source: UsageRecord[]) {
  const firstByFingerprint = new Map<string, UsageRecord>();
  const counts = new Map<string, number>();
  const rawNames = new Map<string, Set<string>>();
  const missingP95: DataQuality['missingP95'] = [];
  const negativeCosts: DataQuality['negativeCosts'] = [];
  const records: NormalizedRecord[] = [];

  for (const item of source) {
    const fingerprint = JSON.stringify([item.date, item.service, item.region, item.requests, item.errors, item.p95_ms, item.cost_usd]);
    counts.set(fingerprint, (counts.get(fingerprint) ?? 0) + 1);
    if (firstByFingerprint.has(fingerprint)) continue;
    firstByFingerprint.set(fingerprint, item);
    const serviceKey = item.service.toLowerCase();
    if (!rawNames.has(serviceKey)) rawNames.set(serviceKey, new Set());
    rawNames.get(serviceKey)!.add(item.service);
    if (item.p95_ms === null) missingP95.push({ date: item.date, service: item.service, region: item.region });
    if (item.cost_usd < 0) negativeCosts.push({ date: item.date, service: item.service, costUsd: item.cost_usd });
    records.push({ ...item, serviceKey, errorRate: item.requests > 0 ? item.errors / item.requests : 0 });
  }

  const duplicates = [...counts.entries()].filter(([, copies]) => copies > 1).map(([fingerprint, copies]) => {
    const r = firstByFingerprint.get(fingerprint)!;
    return { date: r.date, service: r.service, region: r.region, copies, excludedCopies: copies - 1 };
  });
  const namingVariants = [...rawNames.entries()].filter(([, names]) => names.size > 1).map(([canonical, names]) => ({ canonical, sourceNames: [...names].sort() }));
  const quality: DataQuality = {
    sourceRecords: source.length,
    uniqueRecords: records.length,
    duplicateCopiesExcluded: source.length - records.length,
    duplicates,
    namingVariants,
    missingP95,
    negativeCosts,
  };
  return { records, quality };
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function getServiceSignals(records: NormalizedRecord[]): ServiceSignal[] {
  const services = [...new Set(records.map((r) => r.serviceKey))].sort();
  return services.map((service) => {
    const series = records.filter((r) => r.serviceKey === service).sort((a, b) => a.date.localeCompare(b.date));
    const baseline = series.slice(0, 20);
    const recent = series.slice(-7);
    const baselineP95 = median(baseline.flatMap((r) => r.p95_ms === null ? [] : [r.p95_ms]));
    const recentP95 = median(recent.flatMap((r) => r.p95_ms === null ? [] : [r.p95_ms]));
    const baselineErrorRate = median(baseline.map((r) => r.errorRate));
    const recentErrorRate = median(recent.map((r) => r.errorRate));
    return {
      service,
      baselineDays: baseline.length,
      recentDays: recent.length,
      baselineP95,
      recentP95,
      baselineErrorRate,
      recentErrorRate,
      latencyElevated: baselineP95 !== null && recentP95 !== null && recentP95 > baselineP95 * 1.5,
      errorsElevated: baselineErrorRate !== null && recentErrorRate !== null && recentErrorRate > baselineErrorRate * 1.5,
    };
  });
}
