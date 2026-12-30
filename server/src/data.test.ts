import { describe, expect, it } from 'vitest';
import { analyzeRecords, getServiceSignals, loadRecords, type UsageRecord } from './data.js';
import { fileURLToPath } from 'node:url';

const sourcePath = fileURLToPath(new URL('../../data/service-usage.json', import.meta.url));

describe('usage data handling', () => {
  it('loads the supplied file and reports duplicate, null, negative, and naming issues', () => {
    const source = loadRecords(sourcePath);
    const { records, quality } = analyzeRecords(source);
    expect(source).toHaveLength(241);
    expect(records).toHaveLength(240);
    expect(quality.duplicateCopiesExcluded).toBe(1);
    expect(quality.duplicates).toEqual([{ date: '2026-10-12', service: 'payments-api', region: 'ap-south-1', copies: 2, excludedCopies: 1 }]);
    expect(quality.missingP95).toHaveLength(2);
    expect(quality.negativeCosts).toEqual([{ date: '2026-10-09', service: 'search', costUsd: -130.28 }]);
    expect(quality.namingVariants).toEqual([{ canonical: 'payments-api', sourceNames: ['Payments-API', 'payments-api'] }]);
    expect(source.find((r) => r.service === 'Payments-API')?.service).toBe('Payments-API');
  });

  it('excludes exact copies from aggregate input while preserving source values and null p95', () => {
    const row: UsageRecord = { date: '2026-01-01', service: 'x', region: 'r', requests: 10, errors: 1, p95_ms: null, cost_usd: -2 };
    const { records, quality } = analyzeRecords([row, { ...row }]);
    expect(records).toHaveLength(1);
    expect(records[0]?.p95_ms).toBeNull();
    expect(records[0]?.cost_usd).toBe(-2);
    expect(quality.duplicateCopiesExcluded).toBe(1);
    expect(quality.negativeCosts).toHaveLength(1);
    expect(quality.missingP95).toHaveLength(1);
  });

  it('flags service trend elevations from real baseline and recent medians', () => {
    const { records } = analyzeRecords(loadRecords(sourcePath));
    const search = getServiceSignals(records).find((item) => item.service === 'search');
    expect(search?.latencyElevated).toBe(true);
    expect(search?.errorsElevated).toBe(true);
  });
});
