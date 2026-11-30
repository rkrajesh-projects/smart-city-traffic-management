import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, SlidersHorizontal, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api';
import { CongestionBadge } from '../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingPanel } from '../components/StateViews';

export function TrafficTrendsPage() {
  const [trends, setTrends] = useState(null);
  const [locations, setLocations] = useState([]);
  const [selectedLocId, setSelectedLocId] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTrends = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const [trendData, locData] = await Promise.all([
          api.getTrafficTrends({
            location_id: selectedLocId || undefined,
            limit: 60,
          }),
          api.listLocations(),
        ]);
        setTrends(trendData);
        setLocations(Array.isArray(locData) ? locData : []);
      } catch (err) {
        setError(err.message || 'Failed to load congestion trends.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [selectedLocId]
  );

  useEffect(() => {
    loadTrends(false);
  }, [loadTrends]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => {
      loadTrends(true);
    }, 10000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadTrends]);

  if (loading) return <LoadingPanel label="Loading rule-based congestion trends..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => loadTrends(false)} />;

  const rules = trends?.rules;
  const stats = trends?.location_stats || [];
  const history = trends?.history || [];

  const chartData = history.map((item) => ({
    time: new Date(item.recorded_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    corridor: item.location_code,
    congestion: item.congestion_pct,
    speed: item.avg_speed_kmh,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Rule-Based Congestion Trends & Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Historical simulated telemetry trends and location-wise capacity utilization rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              autoRefresh
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-control-card'
            }`}
          >
            {autoRefresh ? 'Live Polling: ON (10s)' : 'Live Polling: OFF'}
          </button>
          <button
            type="button"
            onClick={() => loadTrends(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-control-card px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Configurable Rule Thresholds Card */}
      {rules && (
        <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-cyan-600 dark:text-cyan-300 font-semibold text-sm">
            <SlidersHorizontal className="h-4 w-4" />
            Active Rule-Based Classification Thresholds
          </div>
          <p className="text-xs font-mono text-slate-700 dark:text-slate-200">{rules.formula}</p>
          <div className="flex flex-wrap gap-3 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-0.5 text-emerald-600 dark:text-emerald-300">
              Low: {rules.labels.Low}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-0.5 text-amber-600 dark:text-amber-300">
              Medium: {rules.labels.Medium}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/15 px-3 py-0.5 text-rose-600 dark:text-rose-300">
              High (Triggers Alert): {rules.labels.High}
            </span>
          </div>
        </div>
      )}

      {/* Historical Trend Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-cyan-500" />
            <div>
              <h2 className="text-base font-semibold">Historical Congestion Trend</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chronological simulated readings from traffic_data.json
              </p>
            </div>
          </div>

          <select
            aria-label="Filter trend by corridor"
            value={selectedLocId}
            onChange={(e) => setSelectedLocId(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-xs font-medium"
          >
            <option value="">All Chennai Corridors</option>
            {locations.map(({ location }) => (
              <option key={location.id} value={location.id}>
                {location.name} ({location.code})
              </option>
            ))}
          </select>
        </div>

        {chartData.length === 0 ? (
          <EmptyState
            title="No historical readings yet"
            description="Simulate traffic readings from Traffic Monitoring to populate trend charts."
          />
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    color: '#f8fafc',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="congestion"
                  name="Congestion %"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Location-Wise Congestion Statistics */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 space-y-4">
        <h2 className="text-base font-semibold">Location-Wise Congestion Statistics</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="pb-2.5 font-semibold">Corridor</th>
                <th className="pb-2.5 font-semibold">Zone</th>
                <th className="pb-2.5 font-semibold">Readings</th>
                <th className="pb-2.5 font-semibold">Avg %</th>
                <th className="pb-2.5 font-semibold">Min / Max %</th>
                <th className="pb-2.5 font-semibold">Avg Speed</th>
                <th className="pb-2.5 font-semibold">High Alerts</th>
                <th className="pb-2.5 font-semibold">Latest Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {stats.map((row) => (
                <tr key={row.location_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 font-medium">
                    <p>{row.location_name}</p>
                    <p className="text-[11px] font-mono text-slate-400">{row.location_code}</p>
                  </td>
                  <td className="py-3">{row.zone}</td>
                  <td className="py-3 font-mono">{row.readings_count}</td>
                  <td className="py-3 font-mono font-semibold">{row.avg_congestion_pct}%</td>
                  <td className="py-3 font-mono text-slate-500 dark:text-slate-400">
                    {row.min_congestion_pct}% / {row.max_congestion_pct}%
                  </td>
                  <td className="py-3 font-mono">{row.avg_speed_kmh} km/h</td>
                  <td className="py-3 font-mono text-rose-500 font-semibold">
                    {row.high_congestion_events}
                  </td>
                  <td className="py-3">
                    {row.latest_level ? <CongestionBadge level={row.latest_level} /> : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
