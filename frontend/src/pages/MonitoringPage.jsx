import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Plus, RefreshCw, Search, Trash2, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { CongestionBadge } from '../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingPanel } from '../components/StateViews';

export function MonitoringPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newLoc, setNewLoc] = useState({
    code: '',
    name: '',
    zone: '',
    latitude: '13.0500',
    longitude: '80.2500',
    road_capacity: '2000',
    speed_limit_kmh: '50',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadLocations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await api.listLocations();
      setLocations(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to fetch traffic corridors.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLocations(false);
  }, [loadLocations]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = setInterval(() => loadLocations(true), 10000);
    return () => clearInterval(timer);
  }, [autoRefresh, loadLocations]);

  const zones = useMemo(
    () => Array.from(new Set(locations.map((item) => item.location.zone))).sort(),
    [locations]
  );

  const filtered = useMemo(() => {
    return locations.filter((item) => {
      const term = search.trim().toLowerCase();
      if (
        term &&
        !item.location.name.toLowerCase().includes(term) &&
        !item.location.code.toLowerCase().includes(term) &&
        !item.location.zone.toLowerCase().includes(term)
      ) {
        return false;
      }
      if (zoneFilter && item.location.zone !== zoneFilter) return false;
      if (levelFilter && item.latest_reading?.congestion_level !== levelFilter) return false;
      return true;
    });
  }, [locations, search, zoneFilter, levelFilter]);

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const created = await api.simulateTraffic({});
      toast.success(`Generated ${created.length} simulated corridor readings.`);
      await loadLocations();
      window.dispatchEvent(new Event('sctm:notifications-updated'));
    } catch (err) {
      toast.error(err.message || 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const handleCreateLocation = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.createLocation({
        code: newLoc.code.trim().toUpperCase(),
        name: newLoc.name.trim(),
        zone: newLoc.zone.trim(),
        latitude: Number(newLoc.latitude),
        longitude: Number(newLoc.longitude),
        road_capacity: Number(newLoc.road_capacity),
        speed_limit_kmh: Number(newLoc.speed_limit_kmh),
      });
      toast.success(`Added corridor ${newLoc.code.toUpperCase()}`);
      setShowAddModal(false);
      setNewLoc({
        code: '',
        name: '',
        zone: '',
        latitude: '13.0500',
        longitude: '80.2500',
        road_capacity: '2000',
        speed_limit_kmh: '50',
      });
      await loadLocations();
    } catch (err) {
      toast.error(err.message || 'Failed to add corridor.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteLocation = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteLocation(deleteTarget.id);
      toast.success(`Deleted corridor ${deleteTarget.name}`);
      setDeleteTarget(null);
      await loadLocations();
    } catch (err) {
      toast.error(err.message || 'Failed to delete corridor.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingPanel label="Loading Chennai traffic monitoring feeds..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => loadLocations(false)} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight">Traffic Monitoring</h1>
            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
              Simulated Telemetry (No Live Cameras)
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Real-time corridor metrics stored in JSON telemetry logs across Chennai junctions.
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
            onClick={() => loadLocations(false)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-control-card px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                disabled={simulating}
                onClick={handleSimulate}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50 transition"
              >
                <Zap className="h-3.5 w-3.5" />
                {simulating ? 'Simulating...' : 'Simulate Readings'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Corridor
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-4">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            aria-label="Search corridors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by corridor name, code, or zone..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg pl-10 pr-3 py-2 text-sm focus:border-cyan-500 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by zone"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none"
        >
          <option value="">All Zones</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by congestion level"
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none"
        >
          <option value="">All Congestion Levels</option>
          <option value="Low">Low</option>
          <option value="Medium">Medium</option>
          <option value="High">High</option>
        </select>
      </div>

      {/* Data Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching corridors"
          description="Try clearing your search or status filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3.5">Corridor</th>
                <th className="px-4 py-3.5">Zone</th>
                <th className="px-4 py-3.5">Vehicles</th>
                <th className="px-4 py-3.5">Avg Speed</th>
                <th className="px-4 py-3.5">Capacity</th>
                <th className="px-4 py-3.5">Congestion</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Source</th>
                {isAdmin && <th className="px-4 py-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {filtered.map(({ location, latest_reading, active_incidents }) => (
                <tr
                  key={location.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <Activity className="h-4 w-4 text-cyan-500 shrink-0" />
                      <div>
                        <p className="font-semibold">{location.name}</p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                          {location.code} · {active_incidents} open incidents
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-xs">{location.zone}</td>
                  <td className="px-4 py-4 font-mono">
                    {latest_reading ? latest_reading.vehicle_count.toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-4 font-mono">
                    {latest_reading ? `${latest_reading.avg_speed_kmh} km/h` : '—'}
                  </td>
                  <td className="px-4 py-4 font-mono">{location.road_capacity.toLocaleString()}</td>
                  <td className="px-4 py-4 font-mono font-semibold">
                    {latest_reading ? `${latest_reading.congestion_pct.toFixed(1)}%` : '—'}
                  </td>
                  <td className="px-4 py-4">
                    {latest_reading ? (
                      <CongestionBadge level={latest_reading.congestion_level} />
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      {latest_reading?.data_source || 'simulated'}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        aria-label={`Delete ${location.name}`}
                        onClick={() => setDeleteTarget(location)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Corridor Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleCreateLocation}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-control-card p-6 shadow-2xl space-y-4"
          >
            <h2 className="text-lg font-bold">Add Traffic Corridor</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Code (e.g. CHN-SHOL)</label>
                <input
                  required
                  value={newLoc.code}
                  onChange={(e) => setNewLoc({ ...newLoc, code: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Zone</label>
                <input
                  required
                  value={newLoc.zone}
                  onChange={(e) => setNewLoc({ ...newLoc, zone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Corridor Name</label>
              <input
                required
                value={newLoc.name}
                onChange={(e) => setNewLoc({ ...newLoc, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Latitude</label>
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={newLoc.latitude}
                  onChange={(e) => setNewLoc({ ...newLoc, latitude: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Longitude</label>
                <input
                  type="number"
                  step="0.0001"
                  required
                  value={newLoc.longitude}
                  onChange={(e) => setNewLoc({ ...newLoc, longitude: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Road Capacity</label>
                <input
                  type="number"
                  required
                  value={newLoc.road_capacity}
                  onChange={(e) => setNewLoc({ ...newLoc, road_capacity: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Speed Limit (km/h)</label>
                <input
                  type="number"
                  required
                  value={newLoc.speed_limit_kmh}
                  onChange={(e) => setNewLoc({ ...newLoc, speed_limit_kmh: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
              >
                {creating ? 'Saving...' : 'Save Corridor'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Traffic Corridor"
        message={`Remove ${deleteTarget?.name} (${deleteTarget?.code}) from monitored corridors?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteLocation}
      />
    </div>
  );
}
