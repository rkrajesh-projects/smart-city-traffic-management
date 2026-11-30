import { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IncidentStatusBadge, SeverityBadge } from '../components/StatusBadge';
import { EmptyState, ErrorBanner, LoadingPanel } from '../components/StateViews';

const INCIDENT_TYPES = [
  'Road Accident',
  'Vehicle Breakdown',
  'Road Construction',
  'Traffic Signal Failure',
  'Roadblock',
  'Other',
];
const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Reported', 'Under Investigation', 'In Progress', 'Resolved'];

export function IncidentsPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [incidents, setIncidents] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  const [showReportModal, setShowReportModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    location_id: '',
    incident_type: 'Road Accident',
    severity: 'High',
    description: '',
  });

  const [selectedIncident, setSelectedIncident] = useState(null);
  const [statusUpdate, setStatusUpdate] = useState({ status: 'In Progress', resolution_note: '' });
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [incData, locData] = await Promise.all([
        api.listIncidents({
          status: statusFilter || undefined,
          severity: severityFilter || undefined,
          search: search || undefined,
        }),
        api.listLocations(),
      ]);
      const locList = Array.isArray(locData) ? locData : [];
      setIncidents(Array.isArray(incData) ? incData : []);
      setLocations(locList);
      setForm((prev) =>
        prev.location_id || locList.length === 0
          ? prev
          : { ...prev, location_id: locList[0].location.id }
      );
    } catch (err) {
      setError(err.message || 'Failed to load incidents.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleReportIncident = async (e) => {
    e.preventDefault();
    if (!form.location_id || form.description.trim().length < 5) {
      toast.error('Please select a corridor and enter at least 5 characters for description.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createIncident({
        ...form,
        description: form.description.trim(),
      });
      toast.success(`Incident ${created.incident_code} reported.`);
      setShowReportModal(false);
      setForm((prev) => ({ ...prev, description: '' }));
      await loadData();
      window.dispatchEvent(new Event('sctm:notifications-updated'));
    } catch (err) {
      toast.error(err.message || 'Failed to submit incident.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!selectedIncident) return;
    setUpdatingStatus(true);
    try {
      const updated = await api.updateIncidentStatus(selectedIncident.id, {
        status: statusUpdate.status,
        resolution_note: statusUpdate.resolution_note.trim() || undefined,
      });
      toast.success(`Updated ${updated.incident_code} to ${updated.status}`);
      setSelectedIncident(updated);
      await loadData();
      window.dispatchEvent(new Event('sctm:notifications-updated'));
    } catch (err) {
      toast.error(err.message || 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDeleteIncident = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteIncident(deleteTarget.id);
      toast.success(`Deleted ${deleteTarget.incident_code}`);
      if (selectedIncident?.id === deleteTarget.id) setSelectedIncident(null);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err.message || 'Failed to delete incident.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Incident Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Report field incidents, track status progression, and dispatch responses.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowReportModal(true)}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition shadow-lg shadow-rose-500/20"
        >
          <Plus className="h-4 w-4" />
          Report Incident
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-4">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            aria-label="Search incidents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incident code, type, or location..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg pl-10 pr-3 py-2 text-sm focus:border-cyan-500 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by severity"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
        >
          <option value="">All Severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingPanel label="Loading incidents..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : incidents.length === 0 ? (
        <EmptyState
          title="No incidents found"
          description="No traffic incidents match the current filters."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3.5">Incident ID</th>
                <th className="px-4 py-3.5">Type & Description</th>
                <th className="px-4 py-3.5">Location</th>
                <th className="px-4 py-3.5">Severity</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Reported</th>
                <th className="px-4 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
              {incidents.map((inc) => (
                <tr key={inc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-4 font-mono text-xs font-semibold text-cyan-500">
                    {inc.incident_code}
                  </td>
                  <td className="px-4 py-4 max-w-xs">
                    <p className="font-semibold">{inc.incident_type}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {inc.description}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-xs">{inc.location_name}</td>
                  <td className="px-4 py-4">
                    <SeverityBadge severity={inc.severity} />
                  </td>
                  <td className="px-4 py-4">
                    <IncidentStatusBadge status={inc.status} />
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
                    {new Date(inc.reported_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-4 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      aria-label={`Inspect ${inc.incident_code}`}
                      onClick={() => {
                        setSelectedIncident(inc);
                        setStatusUpdate({
                          status: inc.status,
                          resolution_note: inc.resolution_note || '',
                        });
                      }}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-cyan-500/10 hover:text-cyan-500 transition"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        aria-label={`Delete ${inc.incident_code}`}
                        onClick={() => setDeleteTarget(inc)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-500 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Report Incident Modal */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleReportIncident}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-control-card p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2 text-rose-500">
              <AlertOctagon className="h-5 w-5" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Report Traffic Incident
              </h2>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Corridor / Location</label>
              <select
                required
                value={form.location_id}
                onChange={(e) => setForm({ ...form, location_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              >
                {locations.map(({ location }) => (
                  <option key={location.id} value={location.id}>
                    {location.name} ({location.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Incident Type</label>
                <select
                  value={form.incident_type}
                  onChange={(e) => setForm({ ...form, incident_type: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                >
                  {INCIDENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Severity</label>
                <select
                  value={form.severity}
                  onChange={(e) => setForm({ ...form, severity: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Describe lane blockage, hazard, or traffic impact..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Incident Details & Admin Status Modal */}
      {selectedIncident && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-control-card p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-semibold text-cyan-500">
                  {selectedIncident.incident_code}
                </p>
                <h2 className="text-lg font-bold">{selectedIncident.incident_type}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedIncident.location_name} · Reported by {selectedIncident.reported_by_name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <SeverityBadge severity={selectedIncident.severity} />
                <IncidentStatusBadge status={selectedIncident.status} />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-control-bg p-3.5 text-sm">
              {selectedIncident.description}
            </div>

            {selectedIncident.resolution_note && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-200">
                <strong>Resolution Note:</strong> {selectedIncident.resolution_note}
              </div>
            )}

            {isAdmin && (
              <form
                onSubmit={handleUpdateStatus}
                className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-cyan-500">
                  Admin Status Control
                </p>
                <select
                  aria-label="Incident workflow status"
                  value={statusUpdate.status}
                  onChange={(e) => setStatusUpdate({ ...statusUpdate, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={statusUpdate.resolution_note}
                  onChange={(e) =>
                    setStatusUpdate({ ...statusUpdate, resolution_note: e.target.value })
                  }
                  placeholder="Optional dispatch / resolution note"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-control-bg px-3 py-2 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={updatingStatus}
                    className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 disabled:opacity-50"
                  >
                    {updatingStatus ? 'Updating...' : 'Update Status'}
                  </button>
                </div>
              </form>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSelectedIncident(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Incident Record"
        message={`Permanently delete ${deleteTarget?.incident_code} (${deleteTarget?.incident_type})?`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteIncident}
      />
    </div>
  );
}
