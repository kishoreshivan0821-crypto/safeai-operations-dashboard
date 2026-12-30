import { describe, expect, it } from 'vitest';
import { dashboardResponse } from './app.js';
import { analyzeRecords, loadRecords } from './data.js';
import { fileURLToPath } from 'node:url';

const { records, quality } = analyzeRecords(loadRecords(fileURLToPath(new URL('../../data/service-usage.json', import.meta.url))));

describe('dashboard API', () => {
  it('returns de-duplicated summary and transparent data quality metadata', async () => {
    const response = dashboardResponse(records, quality, {});
    expect(response.status).toBe(200);
    expect(response.body.summary).toMatchObject({ records: 240 });
    expect(response.body.dataQuality).toMatchObject({ sourceRecords: 241, duplicateCopiesExcluded: 1 });
    expect(response.body.dataQuality.missingP95).toHaveLength(2);
    expect(response.body.serviceNames).toContain('payments-api');
  });

  it('filters by service, region, and inclusive date range', async () => {
    const response = dashboardResponse(records, quality, { service: 'PAYMENTS-API', region: 'ap-south-1', from: '2026-10-12', to: '2026-10-12' });
    expect(response.status).toBe(200);
    expect(response.body.summary).toMatchObject({ records: 1, totalRequests: 92895 });
    expect(response.body.records[0].p95_ms).toBe(167);
  });

  it('rejects malformed or reversed date filters', async () => {
    expect(dashboardResponse(records, quality, { from: 'bad-date' }).status).toBe(400);
    expect(dashboardResponse(records, quality, { from: '2026-10-20', to: '2026-10-01' }).status).toBe(400);
  });

  it('returns an empty summary for a valid range with no matching records', async () => {
    const response = dashboardResponse(records, quality, { service: 'unknown' });
    expect(response.status).toBe(200);
    expect(response.body.summary).toMatchObject({ totalRequests: 0, errorRate: 0 });
    expect(response.body.services).toEqual([]);
  });
});
