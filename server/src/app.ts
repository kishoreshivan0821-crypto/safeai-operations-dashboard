import express, { type Request } from 'express';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DataQuality, NormalizedRecord, UsageRecord } from './data.js';
import { analyzeRecords, getServiceSignals, loadRecords } from './data.js';

export type DashboardQuery = { service?: unknown; from?: unknown; to?: unknown; region?: unknown };
export type DashboardResponse = { status: number; body: Record<string, any> };

export function dashboardResponse(records: NormalizedRecord[], quality: DataQuality, query: DashboardQuery): DashboardResponse {
  const { service, from, to, region } = query;
  for (const [name, value] of Object.entries({ from, to })) {
    if (value !== undefined && (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))) {
      return { status: 400, body: { error: `Invalid ${name} date; expected YYYY-MM-DD` } };
    }
  }
  if (from && to && String(from) > String(to)) return { status: 400, body: { error: 'Start date must be on or before end date' } };
  if (service !== undefined && typeof service !== 'string') return { status: 400, body: { error: 'Invalid service filter' } };
  if (region !== undefined && typeof region !== 'string') return { status: 400, body: { error: 'Invalid region filter' } };

  const filtered = records.filter((r) =>
    (!service || r.serviceKey === String(service).toLowerCase()) &&
    (!region || r.region === region) && (!from || r.date >= from) && (!to || r.date <= to));
  const requests = filtered.reduce((sum, r) => sum + r.requests, 0);
  const errors = filtered.reduce((sum, r) => sum + r.errors, 0);
  const cost = filtered.reduce((sum, r) => sum + r.cost_usd, 0);
  const byService = new Map<string, NormalizedRecord[]>();
  for (const record of filtered) byService.set(record.serviceKey, [...(byService.get(record.serviceKey) ?? []), record]);
  const services = [...byService.entries()].map(([name, rows]) => {
    const count = rows.reduce((n, r) => n + r.requests, 0);
    const errorCount = rows.reduce((n, r) => n + r.errors, 0);
    const latencyValues = rows.flatMap((r) => r.p95_ms === null ? [] : [r.p95_ms]);
    return {
      service: name,
      records: rows.length,
      requests: count,
      errors: errorCount,
      errorRate: count ? errorCount / count : 0,
      averageP95Ms: latencyValues.length ? latencyValues.reduce((a, b) => a + b, 0) / latencyValues.length : null,
      maxP95Ms: latencyValues.length ? Math.max(...latencyValues) : null,
      costUsd: rows.reduce((sum, r) => sum + r.cost_usd, 0),
    };
  }).sort((a, b) => b.requests - a.requests);
  const variants = new Map<string, Set<string>>();
  for (const r of filtered) {
    if (!variants.has(r.serviceKey)) variants.set(r.serviceKey, new Set());
    variants.get(r.serviceKey)!.add(r.service);
  }
  const serviceNames = [...new Set(records.map((r) => r.serviceKey))].sort();
  const regions = [...new Set(records.map((r) => r.region))].sort();
  return {
    status: 200,
    body: {
      filters: { service: service || null, from: from || null, to: to || null, region: region || null },
      summary: { records: filtered.length, totalRequests: requests, totalErrors: errors, errorRate: requests ? errors / requests : 0, totalCostUsd: cost },
      services,
      records: filtered.map(({ serviceKey, errorRate, ...record }) => ({ ...record, serviceKey, errorRate })),
      serviceNames,
      regions,
      serviceSignals: getServiceSignals(records),
      dataQuality: quality,
      namingVariantsInView: [...variants.entries()].filter(([, names]) => names.size > 1).map(([canonical, names]) => ({ canonical, sourceNames: [...names] })),
    },
  };
}

export function createApp(source?: UsageRecord[]) {
  const { records, quality } = analyzeRecords(source ?? loadRecords(fileURLToPath(new URL('../../data/service-usage.json', import.meta.url))));
  const app = express();
  app.disable('x-powered-by');
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/api/dashboard', (req: Request, res) => {
    const result = dashboardResponse(records, quality, req.query);
    return res.status(result.status).json(result.body);
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

  const clientDist = fileURLToPath(new URL('../../dist/', import.meta.url));
  app.use(express.static(clientDist, { index: false, fallthrough: true }));
  app.get(/.*/, (req, res, next) => {
    if (!req.accepts('html')) return res.status(404).end();
    return res.sendFile(join(clientDist, 'index.html'), (error) => {
      if (error) next(error);
    });
  });
  return app;
}
