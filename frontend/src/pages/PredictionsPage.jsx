import { useCallback, useEffect, useState } from 'react';
import { BrainCircuit, Info, Play, Sparkles } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { CongestionBadge } from '../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingPanel } from '../components/StateViews';

const WEATHERS = ['Clear', 'Cloudy', 'Rain', 'Heavy Rain', 'Fog'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function PredictionsPage() {
  const toast = useToast();

  const [locations, setLocations] = useState([]);
  const [history, setHistory] = useState([]);
  const [metricsInfo, setMetricsInfo] = useState(null);
  const [latestBundle, setLatestBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [predicting, setPredicting] = useState(false);

  const [form, setForm] = useState({
    location_id: '',
    hour: '18',
    day_of_week: '0',
    vehicle_count: '1800',
    avg_speed_kmh: '24',
    historical_congestion: '68',
    weather_condition: 'Clear',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [locData, histData, metricData] = await Promise.all([
        api.listLocations(),
        api.getPredictionHistory({ limit: 30 }),
        api.getModelMetrics(),
      ]);
      const locList = Array.isArray(locData) ? locData : [];
      setLocations(locList);
      setHistory(Array.isArray(histData) ? histData : []);
      setMetricsInfo(metricData);

      if (locList.length > 0) {
        const first = locList[0];
        setForm((prev) =>
          prev.location_id
            ? prev
            : {
                ...prev,
                location_id: first.location.id,
                vehicle_count: String(first.latest_reading?.vehicle_count ?? 1800),
                avg_speed_kmh: String(first.latest_reading?.avg_speed_kmh ?? 24),
                historical_congestion: String(first.latest_reading?.congestion_pct ?? 68),
                weather_condition: first.latest_reading?.weather_condition || 'Clear',
              }
        );
      }
    } catch (err) {
      setError(err.message || 'Failed to load prediction workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePrefillFromCorridor = (locId) => {
    const match = locations.find((entry) => entry.location.id === locId);
    setForm((prev) => ({
      ...prev,
      location_id: locId,
      vehicle_count: String(match?.latest_reading?.vehicle_count ?? prev.vehicle_count),
      avg_speed_kmh: String(match?.latest_reading?.avg_speed_kmh ?? prev.avg_speed_kmh),
      historical_congestion: String(
        match?.latest_reading?.congestion_pct ?? prev.historical_congestion
      ),
      weather_condition: match?.latest_reading?.weather_condition || prev.weather_condition,
    }));
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    setPredicting(true);
    try {
      const result = await api.predictCongestion({
        location_id: form.location_id,
        hour: Number(form.hour),
        day_of_week: Number(form.day_of_week),
        vehicle_count: Number(form.vehicle_count),
        avg_speed_kmh: Number(form.avg_speed_kmh),
        historical_congestion: Number(form.historical_congestion),
        weather_condition: form.weather_condition,
      });
      setLatestBundle(result);
      toast.success(`Generated 15 / 30 / 60-minute forecast for ${result.location_name}`);
      const updatedHist = await api.getPredictionHistory({ limit: 30 });
      setHistory(Array.isArray(updatedHist) ? updatedHist : []);
    } catch (err) {
      toast.error(err.message || 'Prediction request failed.');
    } finally {
      setPredicting(false);
    }
  };

  if (loading) return <LoadingPanel label="Loading congestion prediction console..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadAll} />;

  const chartSeries = latestBundle
    ? latestBundle.forecasts.map((item) => ({
        horizon: `+${item.horizon_minutes} min`,
        congestion: item.predicted_congestion_pct,
        confidence: Math.round(item.confidence_score * 100),
      }))
    : history
        .slice(0, 3)
        .reverse()
        .map((item) => ({
          horizon: `+${item.horizon_minutes} min`,
          congestion: item.predicted_congestion_pct,
          confidence: Math.round(item.confidence_score * 100),
        }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Congestion Prediction Console</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Multi-horizon (15, 30, 60-minute) corridor congestion forecasting and historical logs.
        </p>
      </div>

      {/* Honest Model Status Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4 text-sm text-cyan-800 dark:text-cyan-200">
        <Info className="h-5 w-5 shrink-0 mt-0.5 text-cyan-500" />
        <div className="space-y-1">
          <p className="font-semibold">
            Active Model: <span className="font-mono">{metricsInfo?.model_version}</span>{' '}
            {!metricsInfo?.model_trained && '(Heuristic Baseline — Pre-Phase 4 ML)'}
          </p>
          <p className="text-xs opacity-90">{metricsInfo?.note}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Prediction Input Form */}
        <form
          onSubmit={handlePredict}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-cyan-500">
            <BrainCircuit className="h-5 w-5" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Run Corridor Forecast
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Chennai Corridor</label>
            <select
              value={form.location_id}
              onChange={(e) => handlePrefillFromCorridor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
            >
              {locations.map(({ location }) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Hour (0–23)</label>
              <input
                type="number"
                min={0}
                max={23}
                required
                value={form.hour}
                onChange={(e) => setForm({ ...form, hour: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Day of Week</label>
              <select
                value={form.day_of_week}
                onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              >
                {DAYS.map((day, idx) => (
                  <option key={day} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Vehicle Count</label>
              <input
                type="number"
                min={0}
                required
                value={form.vehicle_count}
                onChange={(e) => setForm({ ...form, vehicle_count: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Avg Speed (km/h)</label>
              <input
                type="number"
                step="any"
                min={0}
                required
                value={form.avg_speed_kmh}
                onChange={(e) => setForm({ ...form, avg_speed_kmh: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Historical %</label>
              <input
                type="number"
                step="any"
                min={0}
                max={100}
                required
                value={form.historical_congestion}
                onChange={(e) => setForm({ ...form, historical_congestion: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Weather</label>
              <select
                value={form.weather_condition}
                onChange={(e) => setForm({ ...form, weather_condition: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              >
                {WEATHERS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={predicting || !form.location_id}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 py-2.5 text-sm font-semibold text-white hover:bg-cyan-500 disabled:opacity-50 transition"
          >
            <Play className="h-4 w-4" />
            {predicting ? 'Generating Forecast...' : 'Generate 15 / 30 / 60m Forecast'}
          </button>
        </form>

        {/* Forecast Output & Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">
                {latestBundle ? latestBundle.location_name : 'Latest Stored Forecast Horizon'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                15-minute, 30-minute, and 60-minute predicted congestion levels
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 dark:border-slate-700 px-2.5 py-0.5 text-[11px] font-mono">
              <Sparkles className="h-3 w-3 text-cyan-500" />
              {latestBundle?.model_version || metricsInfo?.model_version}
            </span>
          </div>

          {latestBundle && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {latestBundle.forecasts.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-control-bg p-3.5"
                >
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    +{item.horizon_minutes} Minutes
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-2xl font-bold font-mono">
                      {item.predicted_congestion_pct}%
                    </span>
                    <CongestionBadge level={item.predicted_level} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Confidence: {(item.confidence_score * 100).toFixed(0)}%
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.25} />
                <XAxis dataKey="horizon" stroke="#94a3b8" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 12 }} />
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
                  name="Predicted Congestion %"
                  stroke="#06b6d4"
                  strokeWidth={3}
                  dot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Model Metrics + History */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-semibold">Prediction History</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {metricsInfo?.model_trained
              ? 'Scikit-learn metrics loaded'
              : 'Model metrics pending Phase 4 ML training'}
          </span>
        </div>
        {history.length === 0 ? (
          <EmptyState
            title="No prediction history"
            description="Run a corridor forecast above to store predictions."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="pb-2.5 font-semibold">Corridor</th>
                  <th className="pb-2.5 font-semibold">Horizon</th>
                  <th className="pb-2.5 font-semibold">Predicted %</th>
                  <th className="pb-2.5 font-semibold">Level</th>
                  <th className="pb-2.5 font-semibold">Model</th>
                  <th className="pb-2.5 font-semibold">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                {history.slice(0, 12).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 font-medium">{item.location_name}</td>
                    <td className="py-2.5 font-mono">+{item.horizon_minutes}m</td>
                    <td className="py-2.5 font-mono">{item.predicted_congestion_pct}%</td>
                    <td className="py-2.5">
                      <CongestionBadge level={item.predicted_level} />
                    </td>
                    <td className="py-2.5 font-mono text-slate-500 dark:text-slate-400">
                      {item.model_version}
                    </td>
                    <td className="py-2.5 text-slate-500 dark:text-slate-400">
                      {new Date(item.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
