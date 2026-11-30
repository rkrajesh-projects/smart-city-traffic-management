import { useCallback, useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { AlertOctagon, MapPin, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import {
  CongestionBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '../components/StatusBadge';
import { ErrorBanner, LoadingPanel } from '../components/StateViews';

const CHENNAI_CENTER = [13.01, 80.21];

const CONGESTION_COLOR = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#f43f5e',
};

const SEVERITY_COLOR = {
  Low: '#38bdf8',
  Medium: '#f59e0b',
  High: '#fb923c',
  Critical: '#e11d48',
};

export function TrafficMapPage() {
  const [locations, setLocations] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [selectedCorridor, setSelectedCorridor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadMapData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [locData, incData] = await Promise.all([
        api.listLocations(),
        api.listIncidents(),
      ]);
      const locList = Array.isArray(locData) ? locData : [];
      setLocations(locList);
      setIncidents(Array.isArray(incData) ? incData : []);
      if (locList.length > 0) {
        setSelectedCorridor((prev) => prev || locList[0]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load map data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  if (loading) return <LoadingPanel label="Loading Chennai OpenStreetMap telemetry..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadMapData} />;

  const locMap = Object.fromEntries(locations.map((item) => [item.location.id, item]));
  const openIncidents = incidents.filter((inc) => inc.status !== 'Resolved');

  const selectedIncidents = selectedCorridor
    ? incidents.filter((inc) => inc.location_id === selectedCorridor.location.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Interactive Chennai Traffic Map</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            OpenStreetMap corridor markers colored by simulated congestion & incident severity.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMapData}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-control-card px-4 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Map
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card px-4 py-3 text-xs">
        <span className="font-semibold text-slate-500 dark:text-slate-400">Corridor Status:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-emerald-500" /> Low (&lt;40%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-amber-500" /> Medium (40–69%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-rose-500" /> High (70%+)
        </span>
        <span className="inline-flex items-center gap-1.5 sm:ml-auto text-amber-500 font-medium">
          Simulated Corridor Telemetry · OpenStreetMap
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-[500px] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-lg">
          <MapContainer
            center={CHENNAI_CENTER}
            zoom={11}
            className="h-full w-full"
            scrollWheelZoom
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {locations.map((entry) => {
              const level = entry.latest_reading?.congestion_level || 'Low';
              const color = CONGESTION_COLOR[level] || '#06b6d4';
              return (
                <CircleMarker
                  key={entry.location.id}
                  center={[entry.location.latitude, entry.location.longitude]}
                  radius={12}
                  pathOptions={{
                    color,
                    fillColor: color,
                    fillOpacity: 0.65,
                    weight: 2,
                  }}
                  eventHandlers={{
                    click: () => setSelectedCorridor(entry),
                  }}
                >
                  <Popup>
                    <div className="text-slate-900 space-y-1 min-w-[180px]">
                      <p className="font-bold text-sm">{entry.location.name}</p>
                      <p className="text-xs text-slate-600">
                        {entry.location.code} · {entry.location.zone}
                      </p>
                      {entry.latest_reading && (
                        <p className="text-xs">
                          Congestion: <strong>{entry.latest_reading.congestion_pct}%</strong> (
                          {entry.latest_reading.congestion_level}) ·{' '}
                          {entry.latest_reading.avg_speed_kmh} km/h
                        </p>
                      )}
                      <p className="text-xs text-rose-600 font-semibold">
                        Open Incidents: {entry.active_incidents}
                      </p>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}

            {openIncidents.map((inc, idx) => {
              const locEntry = locMap[inc.location_id];
              if (!locEntry) return null;
              const color = SEVERITY_COLOR[inc.severity] || '#e11d48';
              const offset = 0.0025 * ((idx % 3) + 1);
              return (
                <CircleMarker
                  key={inc.id}
                  center={[
                    locEntry.location.latitude + offset,
                    locEntry.location.longitude + offset,
                  ]}
                  radius={7}
                  pathOptions={{
                    color: '#ffffff',
                    fillColor: color,
                    fillOpacity: 0.95,
                    weight: 2,
                  }}
                  eventHandlers={{
                    click: () => setSelectedCorridor(locEntry),
                  }}
                >
                  <Popup>
                    <div className="text-slate-900 space-y-1">
                      <p className="font-bold text-xs">
                        {inc.incident_code} · {inc.incident_type}
                      </p>
                      <p className="text-xs">
                        Severity: <strong>{inc.severity}</strong> · Status: {inc.status}
                      </p>
                      <p className="text-xs text-slate-600">{inc.description}</p>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>
        </div>

        {/* Selected Corridor Inspector */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-control-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-cyan-500">
            <MapPin className="h-5 w-5" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Corridor Details
            </h2>
          </div>

          {selectedCorridor ? (
            <>
              <div className="space-y-1">
                <p className="text-xs font-mono text-cyan-500">{selectedCorridor.location.code}</p>
                <h3 className="text-lg font-bold">{selectedCorridor.location.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Zone: {selectedCorridor.location.zone} ·{' '}
                  {selectedCorridor.location.latitude.toFixed(4)},{' '}
                  {selectedCorridor.location.longitude.toFixed(4)}
                </p>
              </div>

              {selectedCorridor.latest_reading && (
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-control-bg p-3.5 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Congestion</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="text-base font-bold font-mono">
                        {selectedCorridor.latest_reading.congestion_pct}%
                      </span>
                      <CongestionBadge level={selectedCorridor.latest_reading.congestion_level} />
                    </div>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Avg Speed</p>
                    <p className="mt-1 text-base font-bold font-mono">
                      {selectedCorridor.latest_reading.avg_speed_kmh} km/h
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Vehicles</p>
                    <p className="mt-1 font-mono font-semibold">
                      {selectedCorridor.latest_reading.vehicle_count.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Road Capacity</p>
                    <p className="mt-1 font-mono font-semibold">
                      {selectedCorridor.location.road_capacity.toLocaleString()}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <AlertOctagon className="h-3.5 w-3.5 text-rose-500" />
                  Incidents at this Corridor ({selectedIncidents.length})
                </p>
                {selectedIncidents.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No incidents reported here.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {selectedIncidents.map((inc) => (
                      <div
                        key={inc.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-cyan-500">
                            {inc.incident_code}
                          </span>
                          <SeverityBadge severity={inc.severity} />
                        </div>
                        <p className="font-medium">{inc.incident_type}</p>
                        <IncidentStatusBadge status={inc.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500">Click any marker on the map to inspect.</p>
          )}
        </div>
      </div>
    </div>
  );
}
