/*
 * FR9 — Configuración global (pantallas de horario laboral, festivos y
 * límite de tasa; las dos últimas nuevas según la decisión Q1).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, jsonResponse, problemResponse, stubFetch, adminSession } from '../helpers';
import { invalidateBusinessHoursCache } from '../../src/api/config';
import { saveSession } from '../../src/session/tokens';
import { BusinessHoursPage } from '../../src/screens/admin/config/BusinessHoursPage';
import { HolidaysPage } from '../../src/screens/admin/config/HolidaysPage';
import { RateLimitPage } from '../../src/screens/admin/config/RateLimitPage';
import { BUSINESS_HOURS, HOLIDAY } from '../fixtures';

beforeEach(() => {
  invalidateBusinessHoursCache();
  saveSession(adminSession);
});

describe('BusinessHoursPage (FR9.1)', () => {
  it('carga el horario vigente y guarda con PUT el cuerpo del contrato', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, { ...BUSINESS_HOURS, startTime: '09:00', endTime: '17:00' }),
    );
    renderWithProviders(<BusinessHoursPage />, { route: '/admin/config/business-hours' });

    expect(await screen.findByTestId('bh-day-monday')).toBeChecked();
    expect(screen.getByTestId('bh-day-saturday')).not.toBeChecked();
    expect(screen.getByTestId('bh-open')).toHaveValue('08:00');
    expect(screen.getByTestId('bh-close')).toHaveValue('18:00');
    expect(screen.getByTestId('bh-tz')).toHaveValue('America/Mexico_City');

    await userEvent.clear(screen.getByTestId('bh-open'));
    await userEvent.type(screen.getByTestId('bh-open'), '09:00');
    await userEvent.clear(screen.getByTestId('bh-close'));
    await userEvent.type(screen.getByTestId('bh-close'), '17:00');
    await userEvent.click(screen.getByTestId('bh-save'));

    expect(await screen.findByTestId('bh-toast')).toBeInTheDocument();
    const putCall = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(putCall[0]).toBe('/api/config/business-hours');
    const body = JSON.parse(String(putCall[1].body));
    expect(body.startTime).toBe('09:00');
    expect(body.endTime).toBe('17:00');
    expect(body.days).toEqual(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
    expect(body.timezone).toBe('America/Mexico_City');
  });

  it('valida en el cliente: cierre anterior a la apertura muestra el error sin llamar a la API', async () => {
    const fetchMock = stubFetch(jsonResponse(200, BUSINESS_HOURS));
    renderWithProviders(<BusinessHoursPage />, { route: '/admin/config/business-hours' });

    expect(await screen.findByTestId('bh-open')).toHaveValue('08:00');
    await userEvent.clear(screen.getByTestId('bh-close'));
    await userEvent.type(screen.getByTestId('bh-close'), '07:00');
    await userEvent.click(screen.getByTestId('bh-save'));

    expect(await screen.findByTestId('bh-validation')).toBeInTheDocument();
    expect(screen.getByText('La hora de cierre debe ser posterior a la hora de apertura.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sin ningún día habilitado muestra el error de validación', async () => {
    stubFetch(jsonResponse(200, BUSINESS_HOURS));
    renderWithProviders(<BusinessHoursPage />, { route: '/admin/config/business-hours' });

    expect(await screen.findByTestId('bh-day-monday')).toBeChecked();
    // Deshabilitar los cinco días laborales para dejar el set vacío.
    await userEvent.click(screen.getByTestId('bh-day-monday'));
    await userEvent.click(screen.getByTestId('bh-day-tuesday'));
    await userEvent.click(screen.getByTestId('bh-day-wednesday'));
    await userEvent.click(screen.getByTestId('bh-day-thursday'));
    await userEvent.click(screen.getByTestId('bh-day-friday'));
    await userEvent.click(screen.getByTestId('bh-save'));

    expect(await screen.findByTestId('bh-validation')).toBeInTheDocument();
    expect(screen.getByText('Selecciona al menos un día de la semana habilitado.')).toBeInTheDocument();
  });
});

describe('HolidaysPage (FR9.2, pantalla nueva)', () => {
  it('lista los festivos y permite añadir (upsert POST)', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { holidays: [HOLIDAY] }),
      jsonResponse(201, { date: '2027-01-01', name: 'Año Nuevo' }),
      jsonResponse(200, { holidays: [HOLIDAY, { date: '2027-01-01', name: 'Año Nuevo' }] }),
    );
    renderWithProviders(<HolidaysPage />, { route: '/admin/config/holidays' });

    expect(await screen.findByTestId('holiday-row-2026-12-25')).toBeInTheDocument();

    await userEvent.type(screen.getByTestId('holiday-date'), '2027-01-01');
    await userEvent.type(screen.getByTestId('holiday-name'), 'Año Nuevo');
    await userEvent.click(screen.getByTestId('holiday-add'));

    expect(await screen.findByTestId('holidays-toast')).toBeInTheDocument();
    const postCall = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(postCall[0]).toBe('/api/config/business-hours/holidays');
    expect(JSON.parse(String(postCall[1].body))).toEqual({ date: '2027-01-01', name: 'Año Nuevo' });
  });

  it('permite renombrar (PUT ?date=) y eliminar con confirmación (DELETE ?date= → 204)', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { holidays: [HOLIDAY] }),
      jsonResponse(200, { ...HOLIDAY, name: 'Navidad corporativa' }),
      jsonResponse(200, { holidays: [{ ...HOLIDAY, name: 'Navidad corporativa' }] }),
      new Response(null, { status: 204 }),
      jsonResponse(200, { holidays: [] }),
    );
    renderWithProviders(<HolidaysPage />, { route: '/admin/config/holidays' });

    await screen.findByTestId('holiday-row-2026-12-25');

    // Editar
    await userEvent.click(screen.getByTestId('holiday-edit-2026-12-25'));
    const editDialog = await screen.findByTestId('holiday-edit-modal');
    await userEvent.clear(within(editDialog).getByTestId('holiday-edit-name'));
    await userEvent.type(within(editDialog).getByTestId('holiday-edit-name'), 'Navidad corporativa');
    await userEvent.click(screen.getByTestId('holiday-edit-save'));
    expect(await screen.findByTestId('holidays-toast')).toBeInTheDocument();
    const putCall = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(putCall[0]).toBe('/api/config/business-hours/holidays?date=2026-12-25');

    // Eliminar con confirmación previa
    await userEvent.click(screen.getByTestId('holiday-delete-2026-12-25'));
    await screen.findByTestId('holiday-delete-modal');
    await userEvent.click(screen.getByTestId('holiday-delete-confirm'));
    expect(await screen.findByTestId('holidays-empty')).toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(deleteCall[0]).toBe('/api/config/business-hours/holidays?date=2026-12-25');
  });

  it('sin festivos muestra el estado vacío del design system', async () => {
    stubFetch(jsonResponse(200, { holidays: [] }));
    renderWithProviders(<HolidaysPage />, { route: '/admin/config/holidays' });

    expect(await screen.findByTestId('holidays-empty')).toBeInTheDocument();
  });
});

describe('RateLimitPage (FR9.3, pantalla nueva)', () => {
  it('carga la configuración vigente y guarda con PUT', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { requestsPerMinute: 10, windowSeconds: 60 }),
      jsonResponse(200, { requestsPerMinute: 20, windowSeconds: 60 }),
    );
    renderWithProviders(<RateLimitPage />, { route: '/admin/config/rate-limit' });

    expect(await screen.findByTestId('rl-requests')).toHaveValue(10);
    expect(screen.getByTestId('rl-window')).toHaveValue(60);

    await userEvent.clear(screen.getByTestId('rl-requests'));
    await userEvent.type(screen.getByTestId('rl-requests'), '20');
    await userEvent.click(screen.getByTestId('rl-save'));

    expect(await screen.findByTestId('rl-toast')).toBeInTheDocument();
    const putCall = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(putCall[0]).toBe('/api/config/rate-limit');
    expect(JSON.parse(String(putCall[1].body))).toEqual({ requestsPerMinute: 20, windowSeconds: 60 });
  });

  it('valida el mínimo (≥1) en el cliente sin llamar a la API', async () => {
    const fetchMock = stubFetch(jsonResponse(200, { requestsPerMinute: 10, windowSeconds: 60 }));
    renderWithProviders(<RateLimitPage />, { route: '/admin/config/rate-limit' });

    expect(await screen.findByTestId('rl-requests')).toHaveValue(10);
    await userEvent.clear(screen.getByTestId('rl-requests'));
    await userEvent.type(screen.getByTestId('rl-requests'), '0');
    await userEvent.click(screen.getByTestId('rl-save'));

    expect(await screen.findByTestId('rl-validation')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('error de validación del backend (400) se presenta sin detalles internos', async () => {
    stubFetch(
      jsonResponse(200, { requestsPerMinute: 10, windowSeconds: 60 }),
      problemResponse(400, {
        title: 'Bad Request',
        detail: 'Configuración inválida',
        errors: ['requestsPerMinute: debe ser ≥ 1'],
      }),
    );
    renderWithProviders(<RateLimitPage />, { route: '/admin/config/rate-limit' });

    expect(await screen.findByTestId('rl-requests')).toHaveValue(10);
    await userEvent.clear(screen.getByTestId('rl-requests'));
    await userEvent.type(screen.getByTestId('rl-requests'), '5');
    await userEvent.click(screen.getByTestId('rl-save'));

    await waitFor(() => expect(screen.getByTestId('rl-validation')).toBeInTheDocument());
    expect(screen.getByText('requestsPerMinute: debe ser ≥ 1')).toBeInTheDocument();
  });
});
