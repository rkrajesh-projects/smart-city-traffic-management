const CONGESTION_STYLES = {
  Low: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  Medium: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  High: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
};

const SEVERITY_STYLES = {
  Low: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  Medium: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  High: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
  Critical: 'bg-rose-600/20 text-rose-600 dark:text-rose-300 border-rose-500/50 font-semibold',
};

const INCIDENT_STATUS_STYLES = {
  Reported: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  'Under Investigation': 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  'In Progress': 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
  Resolved: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
};

export function CongestionBadge({ level }) {
  const cls = CONGESTION_STYLES[level] || CONGESTION_STYLES.Low;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {level}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const cls = SEVERITY_STYLES[severity] || SEVERITY_STYLES.Low;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      {severity}
    </span>
  );
}

export function IncidentStatusBadge({ status }) {
  const cls = INCIDENT_STATUS_STYLES[status] || INCIDENT_STATUS_STYLES.Reported;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}
    >
      {status}
    </span>
  );
}
