import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { api } from '../services/api';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      ...actual.api,
      login: vi.fn(),
      register: vi.fn(),
      me: vi.fn(),
    },
  };
});

function renderWithProviders(ui) {
  localStorage.clear();
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

describe('Authentication pages', () => {
  it('validates missing credentials and logs in via API', async () => {
    api.login.mockResolvedValueOnce({
      access_token: 'jwt-token-123',
      token_type: 'bearer',
      expires_in: 3600,
      user: {
        id: 'u-1',
        full_name: 'Ramesh M',
        email: 'ramesh@example.com',
        role: 'user',
        is_active: true,
      },
    });

    renderWithProviders(<LoginPage />);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/enter both/i);

    await user.type(screen.getByLabelText(/email address/i), 'ramesh@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass!1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(api.login).toHaveBeenCalledWith({
        email: 'ramesh@example.com',
        password: 'StrongPass!1',
      });
    });
  });

  it('rejects mismatched passwords on registration', async () => {
    renderWithProviders(<RegisterPage />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/full name/i), 'Ramesh M');
    await user.type(screen.getByLabelText(/email address/i), 'ramesh@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'Password123!');
    await user.type(screen.getByLabelText(/confirm password/i), 'Different123!');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/passwords do not match/i);
  });
});
