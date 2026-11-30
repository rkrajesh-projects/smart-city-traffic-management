import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { EmptyState, ErrorBanner, LoadingPanel } from '../components/StateViews';

const SEVERITY_BADGE = {
  info: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  warning: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  critical: 'bg-rose-600/20 text-rose-600 dark:text-rose-300 border-rose-500/40',
};

export function NotificationsPage() {
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.listNotifications({
        unread_only: unreadOnly ? true : undefined,
      });
      setNotifications(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      await api.markNotificationRead(id);
      toast.info('Notification marked as read.');
      await loadNotifications();
      window.dispatchEvent(new Event('sctm:notifications-updated'));
    } catch (err) {
      toast.error(err.message || 'Failed to mark notification read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await api.markAllNotificationsRead();
      toast.success(`Marked ${res.marked_read} notifications as read.`);
      await loadNotifications();
      window.dispatchEvent(new Event('sctm:notifications-updated'));
    } catch (err) {
      toast.error(err.message || 'Failed to mark all as read.');
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Control Room Notifications</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Alerts for high congestion, critical incidents, and workflow updates ({unreadCount}{' '}
            unread).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setUnreadOnly((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              unreadOnly
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-500'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-control-card'
            }`}
          >
            {unreadOnly ? 'Showing Unread Only' : 'Show Unread Only'}
          </button>
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingPanel label="Loading notifications..." />
      ) : error ? (
        <ErrorBanner message={error} onRetry={loadNotifications} />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="You're all caught up"
          description="No alerts match the current notification filter."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((note) => (
            <div
              key={note.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border p-4 transition ${
                note.is_read
                  ? 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-control-surface/60 opacity-75'
                  : 'border-cyan-500/30 bg-white dark:bg-control-card shadow-sm'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-cyan-500">
                  <Bell className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        SEVERITY_BADGE[note.severity] || SEVERITY_BADGE.info
                      }`}
                    >
                      {note.severity}
                    </span>
                    <h3 className="text-sm font-semibold">{note.title}</h3>
                    {!note.is_read && (
                      <span className="h-2 w-2 rounded-full bg-cyan-500" aria-label="Unread" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{note.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(note.created_at).toLocaleString()}
                  </p>
                </div>
              </div>

              {!note.is_read && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(note.id)}
                  className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
                >
                  <Check className="h-3.5 w-3.5" />
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
