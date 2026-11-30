import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { DashboardPage } from '../pages/DashboardPage';
import { MonitoringPage } from '../pages/MonitoringPage';
import { api } from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      ...actual.api,
      me: vi.fn(),
      getDashboardSummary: vi.fn(),
      listIncidents: vi.fn(),
      getPredictionHistory: vi.fn(),
      listLocations: vi.fn(),
    },
  };
});

const SAMPLE_LOCATIONS = [
  {
    location: {
      id: 'loc-1',
      code: 'CHN-ANNA',
      name: 'Anna Salai - Guindy Flyover',
      zone: 'South-Central',
      latitude: 13.0067,
      longitude: 80.2206,
      road_capacity: 2400,
      speed_limit_kmh: 60,
    },
    latest_reading: {
      id: 'r-1',
      vehicle_count: 2050,
      avg_speed_kmh: 21.5,
      congestion_pct: 77.9,
      congestion_level: 'High',
      weather_condition: 'Clear',
      data_source: 'simulated',
    },
    active_incidents: 1,
  },
  {
    location: {
      id: 'loc-2',
      code: 'CHN-ADY',
      name: 'Adyar Madhya Kailash',
      zone: 'South-East',
      latitude: 13.0063,
      longitude: 80.2465,
      road_capacity: 2000,
      speed_limit_kmh: 50,
    },
    latest_reading: {
      id: 'r-2',
      vehicle_count: 1080,
      avg_speed_kmh: 36.0,
      congestion_pct: 38.4,
      congestion_level: 'Low',
      weather_condition: 'Clear',
      data_source: 'simulated',
    },
    active_incidents: 0,
  },
];

function setupAuth(role = 'admin') {
  localStorage.setItem('sctm_access_token', 'tok-123');
  localStorage.setItem(
    'sctm_user',
    JSON.stringify({ id: 'u1', full_name: 'Admin', email: 'a@example.com', role })
  );
  api.me.mockResolvedValue({ id: 'u1', full_name: 'Admin', email: 'a@example.com', role });
}

describe('Dashboard and Traffic Monitoring', () => {
  it('renders live dashboard summary from API', async () => {
    setupAuth('user');
    api.getDashboardSummary.mockResolvedValueOnce({
      total_locations: 8,
      total_vehicles_monitored: 12750,
      average_congestion_pct: 64.2,
      overall_congestion_level: 'Medium',
      active_incidents: 3,
      resolved_incidents: 1,
      data_source_label: 'Simulated Corridor Telemetry',
      congestion_breakdown: { Low: 2, Medium: 3, High: 3 },
      location_conditions: SAMPLE_LOCATIONS,
    });
    api.listIncidents.mockResolvedValueOnce([]);
    api.getPredictionHistory.mockResolvedValueOnce([]);

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <DashboardPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('12,750')).toBeInTheDocument();
      expect(screen.getByText('64.2%')).toBeInTheDocument();
      expect(screen.getByText('Control Room Overview')).toBeInTheDocument();
    });
  });

  it('filters Chennai corridors and enforces admin actions on MonitoringPage', async () => {
    setupAuth('admin');
    api.listLocations.mockResolvedValue(SAMPLE_LOCATIONS);

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter>
            <MonitoringPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Anna Salai - Guindy Flyover')).toBeInTheDocument();
      expect(screen.getByText('Adyar Madhya Kailash')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /simulate readings/i })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/search corridors/i), 'Guindy');

    expect(screen.getByText('Anna Salai - Guindy Flyover')).toBeInTheDocument();
    expect(screen.queryByText('Adyar Madhya Kailash')).not.toBeInTheDocument();
  });
});
