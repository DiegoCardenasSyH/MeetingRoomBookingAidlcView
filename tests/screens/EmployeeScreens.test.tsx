/*
 * FR2 (catálogo y detalle de sala) y FR3 (búsqueda de disponibilidad).
 * Rutas felices, rango íntegramente no laborable (400 Outside Hours → FR3.2)
 * y sala no encontrada (404 → estado del diseño).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, jsonResponse, problemResponse, stubFetch } from '../helpers';
import { AvailabilityPage } from '../../src/screens/availability/AvailabilityPage';
import { CatalogPage } from '../../src/screens/rooms/CatalogPage';
import { RoomDetailPage } from '../../src/screens/rooms/RoomDetailPage';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { invalidateBusinessHoursCache } from '../../src/api/config';
import { BUSINESS_HOURS, ROOM_ROBLE, ROOMS_LIST_RESPONSE, AVAILABILITY_RESPONSE } from '../fixtures';
import type { ReactElement } from 'react';

function at(route: string, children: ReactElement) {
  return renderWithProviders(children, { route });
}

describe('AvailabilityPage (FR3)', () => {
  beforeEach(() => {
    // La caché de horario laboral es módulo-global: se invalida entre pruebas
    // para que cada prueba consuma su propia respuesta de configuración.
    invalidateBusinessHoursCache();
    stubFetch(jsonResponse(200, BUSINESS_HOURS));
  });

  it('FR3.1 — consulta de disponibilidad y render de resultados con badges', async () => {
    stubFetch(jsonResponse(200, BUSINESS_HOURS), jsonResponse(200, AVAILABILITY_RESPONSE(true)));
    at('/availability', <AvailabilityPage />);

    expect(await screen.findByText('America/Mexico_City (GMT-6)')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('availability-search'));

    expect(await screen.findByTestId('results-section')).toBeInTheDocument();
    expect(await screen.findByText('Sala Roble')).toBeInTheDocument();
    expect(screen.getByText('Sala Pino')).toBeInTheDocument();
    expect(screen.getByText('2 salas activas (2 disponibles)')).toBeInTheDocument();
    expect(screen.getByTestId(`room-reserve-${ROOM_ROBLE.roomId}`)).toBeInTheDocument();
  });

  it('FR3.2 — rango íntegramente no laborable (400 Outside Hours) muestra el banner sin romper la pantalla', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      problemResponse(400, { title: 'Outside Hours', detail: 'El rango consultado está fuera del horario laboral.' }),
    );
    at('/availability', <AvailabilityPage />);

    expect(await screen.findByText('America/Mexico_City (GMT-6)')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('availability-search'));

    expect(await screen.findByTestId('outside-banner')).toBeInTheDocument();
    expect(screen.getByText('Consulta fuera del horario laboral')).toBeInTheDocument();
    // El formulario sigue usable.
    expect(screen.getByTestId('availability-search')).toBeInTheDocument();
  });

  it('sin disponibilidad (todas ocupadas) muestra el estado vacío del diseño', async () => {
    const allOccupied = AVAILABILITY_RESPONSE(false).map((entry) =>
      entry.roomId === ROOM_ROBLE.roomId ? entry : { ...entry, available: false },
    );
    stubFetch(jsonResponse(200, BUSINESS_HOURS), jsonResponse(200, allOccupied));
    at('/availability', <AvailabilityPage />);

    expect(await screen.findByText('America/Mexico_City (GMT-6)')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('availability-search'));

    expect(await screen.findByTestId('empty-banner')).toBeInTheDocument();
    expect(screen.getByText('Sin disponibilidad en este horario')).toBeInTheDocument();
  });

  it('rango que cruza el cierre laboral muestra el banner de disponibilidad parcial con ajuste', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, AVAILABILITY_RESPONSE(true)),
      jsonResponse(200, AVAILABILITY_RESPONSE(true)),
    );
    at('/availability', <AvailabilityPage />);

    expect(await screen.findByText('America/Mexico_City (GMT-6)')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('availability-end'), { target: { value: '19:00' } });
    await userEvent.click(screen.getByTestId('availability-search'));

    expect(await screen.findByTestId('partial-banner')).toBeInTheDocument();
    expect(screen.getByText(/el rango cruza el cierre laboral \(18:00\)/)).toBeInTheDocument();
    // Ajustar re-consulta con el rango acotado al cierre.
    await userEvent.click(screen.getByTestId('partial-adjust'));
    expect(await screen.findByTestId('results-section')).toBeInTheDocument();
  });
});

describe('CatalogPage + RoomDetailPage (FR2)', () => {
  it('FR2.1 — el catálogo lista las salas activas con panel de detalle', async () => {
    stubFetch(jsonResponse(200, ROOMS_LIST_RESPONSE));
    at('/rooms', <CatalogPage />);

    expect(await screen.findByTestId('catalog-view')).toBeInTheDocument();
    expect(screen.getAllByText('Sala Roble').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sala Pino').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('room-detail-name')).toHaveTextContent('Sala Roble');
    expect(screen.getByTestId('room-detail-capacity')).toHaveTextContent('8 personas');
    expect(screen.getByTestId('room-availability')).toBeInTheDocument();
  });

  it('catálogo vacío muestra el estado del diseño', async () => {
    stubFetch(jsonResponse(200, { rooms: [], page: 1, pageSize: 20, total: 0 }));
    at('/rooms', <CatalogPage />);

    expect(await screen.findByTestId('catalog-empty')).toBeInTheDocument();
    expect(screen.getByText('No hay salas activas disponibles')).toBeInTheDocument();
  });

  it('FR2.2 — sala no encontrada (404) muestra el estado "Sala no encontrada" con volver al catálogo', async () => {
    stubFetch(problemResponse(404, { title: 'Not Found', detail: 'Sala inexistente o desactivada.' }));
    atDetail('/rooms/desconocida');

    expect(await screen.findByTestId('room-notfound')).toBeInTheDocument();
    expect(screen.getByText('Sala no encontrada')).toBeInTheDocument();
    expect(screen.getByTestId('room-back-to-catalog')).toBeInTheDocument();
  });

  it('FR2.2 — el detalle de sala muestra la información completa', async () => {
    stubFetch(jsonResponse(200, ROOM_ROBLE));
    atDetail(`/rooms/${ROOM_ROBLE.roomId}`);

    expect(await screen.findByTestId('room-title')).toHaveTextContent('Sala Roble');
    expect(screen.getByTestId('room-capacity')).toHaveTextContent('8 personas');
    expect(screen.getByTestId('room-location')).toHaveTextContent('Piso 3 · Ala Norte');
  });
});

function atDetail(path: string) {
  // RoomDetailPage no consume sesión ni configuración: router en memoria directo.
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/rooms/:roomId" element={<RoomDetailPage />} />
        <Route path="/rooms" element={<CatalogPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
