import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { IncidentsPage } from '../pages/IncidentsPage';
import { PredictionsPage } from '../pages/PredictionsPage';
import { NotificationsPage } from '../pages/NotificationsPage';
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
      getPredictionHistory: vi.fn(),
      getModelMetrics: vi.fn(),
      predictCongestion: vi.fn(),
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

describe('Incidents, Predictions, and Notifications pages', () => {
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

  it('displays heuristic baseline warning and 15/30/60m forecasts on PredictionsPage', async () => {
    setupUser('user');
    api.listLocations.mockResolvedValue([
      {
        location: { id: 'loc-1', code: 'CHN-ANNA', name: 'Anna Salai - Guindy Flyover' },
        latest_reading: {
          vehicle_count: 2050,
          avg_speed_kmh: 21.5,
          congestion_pct: 77.9,
          weather_condition: 'Clear',
        },
      },
    ]);
    api.getPredictionHistory.mockResolvedValue([]);
    api.getModelMetrics.mockResolvedValue({
      model_trained: false,
      model_version: 'baseline-heuristic-v0',
      note: 'Pre-ML baseline active until Phase 4.',
      metrics: null,
    });
    api.predictCongestion.mockResolvedValueOnce({
      location_id: 'loc-1',
      location_name: 'Anna Salai - Guindy Flyover',
      model_version: 'baseline-heuristic-v0',
      is_baseline_fallback: true,
      note: 'Pre-ML baseline estimator active.',
      forecasts: [
        { id: 'f1', horizon_minutes: 15, predicted_congestion_pct: 76.1, predicted_level: 'High', confidence_score: 0.78 },
        { id: 'f2', horizon_minutes: 30, predicted_congestion_pct: 77.5, predicted_level: 'High', confidence_score: 0.71 },
        { id: 'f3', horizon_minutes: 60, predicted_congestion_pct: 79.0, predicted_level: 'High', confidence_score: 0.64 },
      ],
    });

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <PredictionsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/heuristic baseline/i)).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /generate 15 \/ 30 \/ 60m forecast/i }));

    await waitFor(() => {
      expect(screen.getByText('+15 Minutes')).toBeInTheDocument();
      expect(screen.getByText('+30 Minutes')).toBeInTheDocument();
      expect(screen.getByText('+60 Minutes')).toBeInTheDocument();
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
        message: 'Congestion exceeded 75%',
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
