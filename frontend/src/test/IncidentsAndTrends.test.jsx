import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { IncidentsPage } from '../pages/IncidentsPage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { TrafficTrendsPage } from '../pages/TrafficTrendsPage';
import { api } from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      ...actual.api,
      me: vi.fn(),
      listIncidents: vi.fn(),
      listLocations: vi.fn(),
      createIncident: vi.fn(),
      getTrafficTrends: vi.fn(),
      listNotifications: vi.fn(),
      markNotificationRead: vi.fn(),
      markAllNotificationsRead: vi.fn(),
    },
  };
});

function setupUser(role = 'user') {
  localStorage.setItem('sctm_access_token', 'tok-123');
  localStorage.setItem(
    'sctm_user',
    JSON.stringify({ id: 'u1', full_name: 'Operator', email: 'op@example.com', role })
  );
  api.me.mockResolvedValue({ id: 'u1', full_name: 'Operator', email: 'op@example.com', role });
}

describe('Incidents, Rule-Based Trends, and Notifications pages', () => {
  it('submits a new incident report on IncidentsPage', async () => {
    setupUser('user');
    api.listLocations.mockResolvedValue([
      {
        location: { id: 'loc-1', code: 'CHN-ANNA', name: 'Anna Salai - Guindy Flyover' },
        latest_reading: null,
        active_incidents: 0,
      },
    ]);
    api.listIncidents.mockResolvedValue([]);
    api.createIncident.mockResolvedValueOnce({
      id: 'inc-new',
      incident_code: 'INC-CHN-9999',
      incident_type: 'Road Accident',
      severity: 'High',
      status: 'Reported',
      location_name: 'Anna Salai - Guindy Flyover',
      description: 'Two vehicles stalled near Guindy ramp.',
      reported_at: new Date().toISOString(),
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <IncidentsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    const user = userEvent.setup();
    await waitFor(() => expect(screen.getByText('Incident Management')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: /report incident/i }));
    await user.type(
      screen.getByPlaceholderText(/describe lane blockage/i),
      'Two vehicles stalled near Guindy ramp.'
    );
    await user.click(screen.getByRole('button', { name: /submit report/i }));

    await waitFor(() => {
      expect(api.createIncident).toHaveBeenCalledTimes(1);
    });
  });

  it('displays rule-based thresholds, historical trends, and location statistics on TrafficTrendsPage', async () => {
    setupUser('user');
    api.listLocations.mockResolvedValue([
      {
        location: { id: 'loc-1', code: 'CHN-ANNA', name: 'Anna Salai - Guindy Flyover' },
      },
    ]);
    api.getTrafficTrends.mockResolvedValue({
      rules: {
        formula: 'congestion_pct = min(100, round((vehicle_count / road_capacity) * 100, 2))',
        low_max_pct: 40,
        medium_max_pct: 70,
        labels: { Low: '< 40%', Medium: '40% - 69.9%', High: '>= 70%' },
      },
      location_stats: [
        {
          location_id: 'loc-1',
          location_code: 'CHN-ANNA',
          location_name: 'Anna Salai - Guindy Flyover',
          zone: 'South-Central',
          road_capacity: 2400,
          readings_count: 3,
          avg_congestion_pct: 72.67,
          min_congestion_pct: 62.0,
          max_congestion_pct: 85.0,
          avg_speed_kmh: 26.2,
          high_congestion_events: 2,
          latest_congestion_pct: 85.0,
          latest_level: 'High',
        },
      ],
      history: [
        {
          id: 'h1',
          location_id: 'loc-1',
          location_code: 'CHN-ANNA',
          location_name: 'Anna Salai - Guindy Flyover',
          vehicle_count: 2040,
          avg_speed_kmh: 21.5,
          congestion_pct: 85.0,
          congestion_level: 'High',
          weather_condition: 'Clear',
          data_source: 'simulated',
          recorded_at: new Date().toISOString(),
        },
      ],
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <TrafficTrendsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/active rule-based classification thresholds/i)).toBeInTheDocument();
      expect(screen.getByText('Anna Salai - Guindy Flyover')).toBeInTheDocument();
      expect(screen.getByText('72.67%')).toBeInTheDocument();
    });
  });

  it('marks notifications as read on NotificationsPage', async () => {
    setupUser('user');
    api.listNotifications.mockResolvedValue([
      {
        id: 'n-1',
        category: 'high_congestion',
        severity: 'warning',
        title: 'High Congestion: Guindy',
        message: 'Congestion exceeded 70%',
        is_read: false,
        created_at: new Date().toISOString(),
      },
    ]);
    api.markNotificationRead.mockResolvedValueOnce({ id: 'n-1', is_read: true });

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <NotificationsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await waitFor(() => expect(screen.getByText('High Congestion: Guindy')).toBeInTheDocument());

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /mark read/i }));

    await waitFor(() => {
      expect(api.markNotificationRead).toHaveBeenCalledWith('n-1');
    });
  });
});
