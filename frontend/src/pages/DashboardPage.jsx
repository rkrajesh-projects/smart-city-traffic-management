import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Car,
  CheckCircle2,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import {
  CongestionBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingPanel } from '../components/StateViews';

const LEVEL_COLORS = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#f43f5e',
};

export function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [sumData, incData] = await Promise.all([
        api.getDashboardSummary(),
        api.listIncidents(),
      ]);
      setSummary(sumData);
      setIncidents(Array.isArray(incData) ? incData : []);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard summary.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
    const timer = setInterval(() => loadDashboard(true), 15000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  if (loading) {
    return <LoadingPanel label="Loading Chennai Traffic Control Dashboard..." />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={() => loadDashboard(false)} />;
  }

  if (!summary) {
    return (
      <EmptyState
        title="No dashboard metrics available"
        description="Backend returned an empty summary."
      />
    );
  }

  const corridorChartData = summary.location_conditions.map((item) => ({
    code: item.location.code.replace('CHN-', ''),
    name: item.location.name,
    congestion: item.latest_reading?.congestion_pct ?? 0,
    speed: item.latest_reading?.avg_speed_kmh ?? 0,
    level: item.latest_reading?.congestion_level ?? 'Low',
  }));

  const pieData = Object.entries(summary.congestion_breakdown || {}).map(([name, value]) => ({
    name,
    value,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Control Room Overview</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Live telemetry aggregation across Chennai corridors ({summary.data_source_label})
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard(false)}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-control-card px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Telemetry
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Locations</span>
            <MapPin className="h-4 w-4 text-cyan-500" />
          </div>
          <p className="mt-3 text-3xl font-bold font-mono">{summary.total_locations}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Chennai corridors</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Vehicles</span>
            <Car className="h-4 w-4 text-sky-500" />
          </div>
          <p className="mt-3 text-3xl font-bold font-mono">
            {summary.total_vehicles_monitored.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Simulated active count</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Avg Congestion</span>
            <Activity className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="text-3xl font-bold font-mono">
              {summary.average_congestion_pct.toFixed(1)}%
            </span>
            <CongestionBadge level={summary.overall_congestion_level} />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">City-wide mean index</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Incidents</span>
            <AlertOctagon className="h-4 w-4 text-rose-500" />
          </div>
          <p className="mt-3 text-3xl font-bold font-mono text-rose-500">
            {summary.active_incidents}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Open field alerts</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Resolved</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-3 text-3xl font-bold font-mono text-emerald-500">
            {summary.resolved_incidents}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Cleared reports</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Corridor Congestion Percentage</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest simulated congestion index per junction
              </p>
            </div>
            <Link to="/monitoring" className="text-xs font-semibold text-cyan-500 hover:underline">
              Open Monitoring
            </Link>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={corridorChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="code" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="congestion" name="Congestion %" radius={[6, 6, 0, 0]}>
                  {corridorChartData.map((entry) => (
                    <Cell key={entry.code} fill={LEVEL_COLORS[entry.level] || '#06b6d4'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 flex flex-col">
          <h2 className="text-base font-semibold">Congestion Distribution</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Corridors grouped by current status
          </p>
          <div className="h-56 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={4}
                >
                  {pieData.map((entry) => (
                    <Cell key={entry.name} fill={LEVEL_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-center">
            {pieData.map((entry) => (
              <div key={entry.name}>
                <p className="text-xs text-slate-500 dark:text-slate-400">{entry.name}</p>
                <p className="text-lg font-bold font-mono">{entry.value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold">Recent Incident Activity</h2>
            <Link to="/incidents" className="text-xs font-semibold text-cyan-500 hover:underline">
              Manage Incidents
            </Link>
          </div>
          {incidents.length === 0 ? (
            <EmptyState title="No incidents logged" description="All corridors are clear." />
          ) : (
            <div className="space-y-3">
              {incidents.slice(0, 5).map((inc) => (
                <div
                  key={inc.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-semibold text-cyan-500">
                        {inc.incident_code}
                      </span>
                      <span className="text-sm font-medium truncate">{inc.incident_type}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {inc.location_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SeverityBadge severity={inc.severity} />
                    <IncidentStatusBadge status={inc.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Location-Wise Traffic Status</h2>
              {summary.rules && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Rules: Low {summary.rules.labels.Low} · Med {summary.rules.labels.Medium} · High{' '}
                  {summary.rules.labels.High}
                </p>
              )}
            </div>
            <Link to="/trends" className="text-xs font-semibold text-cyan-500 hover:underline">
              Trends & Stats
            </Link>
          </div>
          {summary.location_conditions.length === 0 ? (
            <EmptyState
              title="No corridor readings yet"
              description="Simulate readings in Traffic Monitoring."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="pb-2 font-semibold">Corridor</th>
                    <th className="pb-2 font-semibold">Vehicles / Cap</th>
                    <th className="pb-2 font-semibold">Congestion</th>
                    <th className="pb-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                  {summary.location_conditions.map(({ location, latest_reading }) => (
                    <tr key={location.id}>
                      <td className="py-2.5 font-medium pr-2">{location.name}</td>
                      <td className="py-2.5 font-mono">
                        {latest_reading ? latest_reading.vehicle_count.toLocaleString() : '—'} /{' '}
                        {location.road_capacity.toLocaleString()}
                      </td>
                      <td className="py-2.5 font-mono">
                        {latest_reading ? `${latest_reading.congestion_pct}%` : '—'}
                      </td>
                      <td className="py-2.5">
                        {latest_reading ? (
                          <CongestionBadge level={latest_reading.congestion_level} />
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
