import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AlertTriangle, ArrowUpRight, BarChart3, Bell, Check, CircleHelp, Clock3, Command, Database, DollarSign, Download, Gauge, Layers3, LayoutDashboard, RefreshCw, Search, Settings2, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import type { DashboardData, ServiceSignal } from './types';

type Route = 'dashboard' | 'services' | 'trends' | 'data-quality' | 'settings';
const routeNames: Record<Route, string> = { dashboard: 'Dashboard', services: 'Services', trends: 'Trends', 'data-quality': 'Data Quality', settings: 'Settings' };
const validRoutes: Route[] = ['dashboard', 'services', 'trends', 'data-quality', 'settings'];
const preferenceRoutes: Route[] = ['dashboard', 'services', 'trends', 'data-quality'];
const number = new Intl.NumberFormat('en-US');
const money = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const short = (v: number) => Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const label = (value: string) => value.replace(/-/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase());
const routePath = (route: Route) => `#/${route}`;

function routeFromHash(hash: string): Route | null {
  const candidate = hash.replace(/^#\/?/, '') as Route;
  return validRoutes.includes(candidate) ? candidate : null;
}

function initialRoute(): Route {
  if (typeof window !== 'undefined') {
    const fromHash = routeFromHash(window.location.hash);
    if (fromHash) return fromHash;
    const stored = localStorage.getItem('safeai-default-route') as Route | null;
    if (stored && preferenceRoutes.includes(stored)) return stored;
  }
  return 'dashboard';
}

function signalCopy(signal: ServiceSignal) {
  const details: string[] = [];
  if (signal.latencyElevated && signal.baselineP95 !== null && signal.recentP95 !== null) details.push(`p95 latency is ${Math.round(signal.recentP95)} ms vs ${Math.round(signal.baselineP95)} ms baseline`);
  if (signal.errorsElevated && signal.baselineErrorRate !== null && signal.recentErrorRate !== null) details.push(`error rate is ${pct(signal.recentErrorRate)} vs ${pct(signal.baselineErrorRate)} baseline`);
  return details.join(' · ');
}

function TrendChart({ data }: { data: DashboardData['records'] }) {
  const points = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const row of data) byDate.set(row.date, (byDate.get(row.date) ?? 0) + row.requests);
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data]);
  if (!points.length) return <div className="chart-empty">No activity in this date range.</div>;
  const max = Math.max(...points.map(([, value]) => value), 1);
  const width = 640, height = 170, padX = 12, padY = 12;
  const coords = points.map(([date, value], i) => ({ date, value, x: padX + (points.length === 1 ? 0 : i * (width - padX * 2) / (points.length - 1)), y: height - padY - value / max * (height - padY * 2) }));
  const line = coords.map((p) => `${p.x},${p.y}`).join(' ');
  const area = `M ${coords[0]!.x},${height} L ${coords.map((p) => `${p.x},${p.y}`).join(' L ')} L ${coords.at(-1)!.x},${height} Z`;
  return <div className="chart-wrap">
    <div className="chart-ylabels">{[max, max * .75, max * .5, max * .25, 0].map((n, i) => <span key={i}>{short(n)}</span>)}</div>
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label="Daily requests trend">
      {[0, .25, .5, .75, 1].map((t) => <line key={t} x1="0" x2={width} y1={padY + t * (height - padY * 2)} y2={padY + t * (height - padY * 2)} className="grid-line" />)}
      <path d={area} className="chart-area" /><polyline points={line} className="chart-line" />
    </svg>
    <div className="chart-xlabels"><span>{points[0]![0].slice(5)}</span><span>{points[Math.floor((points.length - 1) / 2)]![0].slice(5)}</span><span>{points.at(-1)![0].slice(5)}</span></div>
  </div>;
}

function RequestVolume({ data, from, to, lastUpdated }: { data: DashboardData; from: string; to: string; lastUpdated: Date }) {
  const uniqueLabel = data.dataQuality.duplicateCopiesExcluded ? `${data.dataQuality.uniqueRecords} unique records` : `${data.dataQuality.uniqueRecords} records`;
  return <section className="panel traffic-panel"><div className="panel-heading"><div><h2>Request volume</h2><p>Daily requests across selected services</p></div><div className="chart-legend"><i /> Requests <span className="range-badge">{from} — {to}</span></div></div><div className="chart-total"><strong>{short(data.summary.totalRequests)}</strong><span>requests in range</span></div><TrendChart data={data.records} /><div className="chart-foot"><span><Clock3 size={13} /> {uniqueLabel} · Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><span>Daily totals</span></div></section>;
}

function ServiceSignals({ data, service }: { data: DashboardData; service: string }) {
  const signals = data.serviceSignals.filter((s) => s.latencyElevated || s.errorsElevated).filter((s) => !service || s.service === service);
  return <section className="panel signals-panel"><div className="panel-heading"><div><h2>Service signals</h2><p>Recent 7-day median vs first 20-day baseline</p></div><span className="signal-count">{signals.length} flagged</span></div>
    {signals.length ? <div className="signal-list">{signals.map((s) => <article className="signal-item" key={s.service}><div className="signal-icon"><TrendingUp size={16} /></div><div className="signal-body"><div className="signal-title"><strong>{label(s.service)}</strong><span>{[s.latencyElevated && 'LATENCY', s.errorsElevated && 'ERRORS'].filter(Boolean).join(' + ')}</span></div><p>{signalCopy(s)}</p></div><ArrowUpRight size={15} className="signal-arrow" /></article>)}</div> : <div className="no-signals"><span><Check size={17} /></span><strong>No elevated trends detected</strong><p>Compared with each service’s earlier baseline.</p></div>}
    <div className="signal-method"><Sparkles size={13} /> Elevated when recent median is more than 1.5× baseline</div>
  </section>;
}

function ServiceTable({ data, compact, serviceSelectRef }: { data: DashboardData; compact: boolean; serviceSelectRef: React.RefObject<HTMLSelectElement | null> }) {
  return <section className={`panel table-panel${compact ? ' compact-table' : ''}`} id="services"><div className="table-head"><div><h2>Service performance</h2><p>Usage, reliability, and latency by service</p></div><button className="table-search" aria-label="Focus service filter" onClick={() => serviceSelectRef.current?.focus()}><Search size={15} /><span>Filter services</span><kbd><Command size={11} /> K</kbd></button></div><div className="table-scroll"><table><thead><tr><th>SERVICE</th><th>REQUESTS</th><th>ERROR RATE</th><th>AVG P95 LATENCY</th><th>MAX P95</th><th>COST</th><th>TREND</th></tr></thead><tbody>{data.services.map((row) => { const signal = data.serviceSignals.find((s) => s.service === row.service); const elevated = signal?.latencyElevated || signal?.errorsElevated; return <tr key={row.service}><td><div className="service-cell"><span className={`service-avatar avatar-${row.service.replace(/[^a-z]/g, '')}`}>{row.service.slice(0, 1).toUpperCase()}</span><div><strong>{label(row.service)}</strong><small>{row.records} daily records</small></div></div></td><td className="numeric">{number.format(row.requests)}</td><td><span className={signal?.errorsElevated ? 'rate high' : 'rate'}>{pct(row.errorRate)}</span></td><td className="numeric">{row.averageP95Ms === null ? 'N/A' : `${Math.round(row.averageP95Ms).toLocaleString()} ms`}</td><td className="numeric">{row.maxP95Ms === null ? 'N/A' : `${row.maxP95Ms.toLocaleString()} ms`}</td><td className="numeric">{money(row.costUsd)}</td><td><span className={elevated ? 'health elevated' : 'health healthy'}><i />{elevated ? 'Elevated' : 'No signal'}</span></td></tr>; })}{!data.services.length && <tr><td colSpan={7} className="empty-row">No services match these filters.</td></tr>}</tbody></table></div><div className="table-footer"><span>Showing <b>{data.services.length}</b> services</span><span>Aggregates exclude {data.dataQuality.duplicateCopiesExcluded} exact duplicate {data.dataQuality.duplicateCopiesExcluded === 1 ? 'copy' : 'copies'}</span></div></section>;
}

function QualityDetails({ data }: { data: DashboardData }) {
  return <div className="quality-detail-list">
    <article><div className="detail-heading"><Database size={16} /><strong>Exact duplicates</strong></div>{data.dataQuality.duplicates.length ? data.dataQuality.duplicates.map((d) => <p key={`${d.date}-${d.service}`}>{d.date}: {d.service} in {d.region} appears {d.copies} times. One identical copy excluded from aggregates.</p>) : <p>No exact duplicate records found.</p>}</article>
    <article><div className="detail-heading"><AlertTriangle size={16} /><strong>Service naming</strong></div>{data.dataQuality.namingVariants.length ? data.dataQuality.namingVariants.map((v) => <p key={v.canonical}>Grouped as <b>{v.canonical}</b> for filters and totals; source labels retained: {v.sourceNames.join(', ')}.</p>) : <p>No casing variants found.</p>}</article>
    <article><div className="detail-heading"><Gauge size={16} /><strong>Null p95 latency</strong></div>{data.dataQuality.missingP95.length ? data.dataQuality.missingP95.map((r) => <p key={`${r.date}-${r.service}`}>{r.date}: {r.service} ({r.region}) has p95_ms = null. Displayed as N/A and omitted from latency averages.</p>) : <p>No missing latency values.</p>}</article>
    <article><div className="detail-heading"><DollarSign size={16} /><strong>Negative cost</strong></div>{data.dataQuality.negativeCosts.length ? data.dataQuality.negativeCosts.map((r) => <p key={`${r.date}-${r.service}`}>{r.date}: {r.service} has recorded cost {money(r.costUsd)}. Included as provided and flagged for review.</p>) : <p>No negative cost values.</p>}</article>
  </div>;
}

export default function App() {
  const [route, setRoute] = useState<Route>(initialRoute);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [service, setService] = useState('');
  const [region, setRegion] = useState('');
  const [from, setFrom] = useState('2026-10-01');
  const [to, setTo] = useState('2026-10-30');
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [defaultRoute, setDefaultRoute] = useState<Route>(() => {
    const saved = localStorage.getItem('safeai-default-route') as Route | null;
    return saved && preferenceRoutes.includes(saved) ? saved : 'dashboard';
  });
  const [compactTable, setCompactTable] = useState(() => localStorage.getItem('safeai-compact-table') === 'true');
  const [exportStatus, setExportStatus] = useState('');
  const serviceSelectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const syncRoute = () => setRoute(routeFromHash(window.location.hash) ?? defaultRoute);
    window.addEventListener('hashchange', syncRoute);
    if (!routeFromHash(window.location.hash)) window.history.replaceState(null, '', routePath(defaultRoute));
    return () => window.removeEventListener('hashchange', syncRoute);
  }, [defaultRoute]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        serviceSelectRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    if (route !== 'settings') window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [route]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (service) params.set('service', service);
    if (region) params.set('region', region);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    let active = true;
    fetch(`/api/dashboard?${params}`).then(async (response) => {
      if (!response.ok) throw new Error((await response.json()).error ?? 'Unable to load dashboard');
      return response.json() as Promise<DashboardData>;
    }).then((result) => { if (active) { setData(result); setError(''); setLastUpdated(new Date()); } }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load dashboard'); });
    return () => { active = false; };
  }, [service, region, from, to]);

  const chooseDefaultRoute = (value: Route) => {
    setDefaultRoute(value);
    localStorage.setItem('safeai-default-route', value);
  };
  const chooseCompact = (value: boolean) => {
    setCompactTable(value);
    localStorage.setItem('safeai-compact-table', String(value));
  };
  const resetFilters = () => { setService(''); setRegion(''); setFrom('2026-10-01'); setTo('2026-10-30'); };
  const download = () => {
    if (!data) return;
    const csvRows = [['service', 'requests', 'errors', 'error_rate', 'average_p95_ms', 'cost_usd'], ...data.services.map((s) => [s.service, s.requests, s.errors, s.errorRate, s.averageP95Ms ?? 'N/A', s.costUsd])];
    const content = csvRows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'safeai-service-summary.csv';
    anchor.click();
    URL.revokeObjectURL(url);
    setExportStatus(`Exported ${data.services.length} service rows for ${from} to ${to}.`);
    window.setTimeout(() => setExportStatus(''), 3500);
  };

  const showFilters = route === 'dashboard' || route === 'services' || route === 'trends';
  const heading = route === 'dashboard' ? 'System overview' : route === 'services' ? 'Service performance' : route === 'trends' ? 'Usage trends' : route === 'data-quality' ? 'Data quality' : 'Settings';

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><ShieldCheck size={19} strokeWidth={2.3} /></div><span>safe<span className="brand-ai">ai</span><small>OPERATIONS</small></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <div className="workspace" aria-label="SafeAI workspace, local dataset"><div className="workspace-icon">S</div><div><strong>SafeAI workspace</strong><span>Local dataset</span></div></div>
      <nav className="nav-list" aria-label="Main navigation">
        <div className="nav-caption">OVERVIEW</div>
        {(['dashboard', 'services', 'trends'] as Route[]).map((item) => <a key={item} className={`nav-item${route === item ? ' active' : ''}`} href={routePath(item)} aria-label={routeNames[item]} aria-current={route === item ? 'page' : undefined} title={routeNames[item]}>{item === 'dashboard' ? <LayoutDashboard size={17} /> : item === 'services' ? <Layers3 size={17} /> : <BarChart3 size={17} />}{routeNames[item]}{route === item && <span className="active-dot" />}</a>)}
        <div className="nav-caption nav-caption-gap">MANAGE</div>
        <a className={`nav-item${route === 'data-quality' ? ' active' : ''}`} href={routePath('data-quality')} aria-label="Data Quality" aria-current={route === 'data-quality' ? 'page' : undefined} title="Data Quality"><Database size={17} />Data Quality<span className="nav-count">{data?.dataQuality.duplicateCopiesExcluded ?? 0}</span></a>
        <a className={`nav-item${route === 'settings' ? ' active' : ''}`} href={routePath('settings')} aria-label="Settings" aria-current={route === 'settings' ? 'page' : undefined} title="Settings"><Settings2 size={17} />Settings{route === 'settings' && <span className="active-dot" />}</a>
      </nav>
      <div className="sidebar-bottom"><div className="status-pill"><span className="status-dot" /> Local data source</div><div className="user-row" aria-label="Operations profile, local dashboard"><div className="avatar">OP</div><div><strong>Operations</strong><span>Local dashboard</span></div></div></div>
    </aside>

    <main className="main-content">
      <header className="topbar"><div className="breadcrumb"><a href={routePath('dashboard')}>Operations</a><span>/</span><b aria-current="page">{routeNames[route]}</b></div><div className="top-actions"><span className="top-icon" title="Help information is not configured" aria-label="Help information is not configured"><CircleHelp size={18} /></span><span className="top-icon" title="No notification feed is configured" aria-label="No notification feed is configured"><Bell size={18} /></span><div className="top-divider" /><span className="top-date">Oct 2026</span></div></header>
      <div className="page-content">
        <section className="page-heading"><div><div className="eyebrow"><span className="live-dot" /> SERVICE OPERATIONS</div><h1>{heading}</h1><p>{route === 'settings' ? 'Set local dashboard display preferences.' : route === 'data-quality' ? 'Review source integrity checks and handling.' : 'Review service usage, reliability, and recorded spend.'}</p></div>{route !== 'settings' && route !== 'data-quality' && <button className="export-button" onClick={download} disabled={!data}><Download size={15} /> Export report</button>}</section>
        {showFilters && <section className="filter-bar" aria-label="Dashboard filters"><div className="filter-lead"><span className="filter-icon"><Settings2 size={15} /></span><span>Filters</span></div><label className="filter-control"><span>Service</span><select ref={serviceSelectRef} aria-label="Filter by service" value={service} onChange={(e) => setService(e.target.value)}><option value="">All services</option>{data?.serviceNames.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label><label className="filter-control"><span>Region</span><select aria-label="Filter by region" value={region} onChange={(e) => setRegion(e.target.value)}><option value="">All regions</option>{data?.regions.map((r) => <option key={r}>{r}</option>)}</select></label><div className="filter-date"><label><span>From</span><input aria-label="Start date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><span className="date-arrow" aria-hidden="true">→</span><label><span>To</span><input aria-label="End date" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div><button className="reset-button" onClick={resetFilters}><RefreshCw size={13} /> Reset filters</button></section>}

        {error && <div className="error-banner" role="alert"><AlertTriangle size={17} /> {error}</div>}
        {!data && !error && <div className="loading"><span className="spinner" /> Loading service data…</div>}
        {data && route === 'dashboard' && <>
          <section className="metrics-grid" aria-label="Key metrics"><article className="metric-card"><div className="metric-top"><span>Total requests</span><span className="metric-icon blue"><Activity size={17} /></span></div><div className="metric-value">{number.format(data.summary.totalRequests)}</div><div className="metric-foot"><span className="trend neutral">{data.summary.records} daily records</span><span>for selected range</span></div></article><article className="metric-card"><div className="metric-top"><span>Error rate</span><span className="metric-icon amber"><AlertTriangle size={16} /></span></div><div className="metric-value">{pct(data.summary.errorRate)}</div><div className="metric-foot"><span className="trend neutral">{data.summary.totalErrors.toLocaleString()} errors</span><span>weighted by requests</span></div></article><article className="metric-card"><div className="metric-top"><span>Total cost</span><span className="metric-icon green"><DollarSign size={17} /></span></div><div className="metric-value">{money(data.summary.totalCostUsd)}</div><div className="metric-foot"><span className="trend neutral">Sum of recorded spend</span><span>USD</span></div></article></section>
          <div className="content-grid"><RequestVolume data={data} from={from} to={to} lastUpdated={lastUpdated} /><ServiceSignals data={data} service={service} /></div>
          <ServiceTable data={data} compact={compactTable} serviceSelectRef={serviceSelectRef} />
          <section className="quality-strip"><div className="quality-leading"><span className="quality-icon"><Database size={16} /></span><div><strong>Data quality checks</strong><span>Source records are preserved; exact duplicate copies are excluded from totals.</span></div></div><div className="quality-items"><span><Check size={14} /> {data.dataQuality.uniqueRecords} unique</span><span className={data.dataQuality.missingP95.length ? 'quality-warning' : ''}><AlertTriangle size={14} /> {data.dataQuality.missingP95.length} missing p95</span><a href={routePath('data-quality')}>View details <ArrowUpRight size={13} /></a></div></section>
        </>}
        {data && route === 'services' && <ServiceTable data={data} compact={compactTable} serviceSelectRef={serviceSelectRef} />}
        {data && route === 'trends' && <div className="content-grid"><RequestVolume data={data} from={from} to={to} lastUpdated={lastUpdated} /><ServiceSignals data={data} service={service} /></div>}
        {data && route === 'data-quality' && <section className="panel data-quality-page"><div className="quality-summary"><div><strong>{data.dataQuality.sourceRecords}</strong><span>source records</span></div><div><strong>{data.dataQuality.uniqueRecords}</strong><span>unique records</span></div><div><strong>{data.dataQuality.duplicateCopiesExcluded}</strong><span>duplicate copies excluded</span></div></div><QualityDetails data={data} /></section>}
        {route === 'settings' && <section className="panel settings-page"><div className="settings-section"><div><h2>Default start page</h2><p>Choose which dashboard page opens when no route is selected.</p></div><label className="setting-control"><span className="sr-only">Default start page</span><select aria-label="Default start page" value={defaultRoute} onChange={(event) => chooseDefaultRoute(event.target.value as Route)}>{preferenceRoutes.map((item) => <option value={item} key={item}>{routeNames[item]}</option>)}</select></label></div><div className="settings-section"><div><h2>Service table density</h2><p>Use tighter rows to show more service data at once.</p></div><label className="switch-control"><input type="checkbox" checked={compactTable} onChange={(event) => chooseCompact(event.target.checked)} /><span className="switch-track" aria-hidden="true" /><span>{compactTable ? 'Compact' : 'Comfortable'}</span></label></div><div className="settings-footer"><span>Preferences are saved in this browser only.</span><button className="reset-button" onClick={() => { chooseDefaultRoute('dashboard'); chooseCompact(false); setExportStatus('Preferences restored to defaults.'); window.setTimeout(() => setExportStatus(''), 3000); }}>Restore defaults</button></div></section>}
        {exportStatus && <div className="action-toast" role="status">{exportStatus}</div>}
        <footer className="footer"><span>SafeAI Operations</span><span>Source: service-usage.json <i /> {data ? `${data.dataQuality.sourceRecords} source records` : '—'}</span></footer>
      </div>
    </main>
  </div>;
}
