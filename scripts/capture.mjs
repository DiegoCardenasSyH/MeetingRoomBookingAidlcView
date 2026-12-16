/*
 * capture.mjs — arnés de VALIDACIÓN VISUAL (Step 7a/10, NFR1.3).
 *
 * Arranca el arnés de contrato (scripts/mock-api.mjs) y `vite preview`,
 * recorre con Playwright las pantallas implementadas y las compara contra
 * los diseños de ./uiux/ capturando PNG a dimensiones de referencia
 * (1280×1024) en docs/visual-validation/. Comportamiento responsive con
 * capturas a 375×812.
 *
 * NO forma parte de la aplicación: evidencia de fidelidad visual.
 * Uso: npm run capture
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const workspaceRoot = path.resolve(repoRoot, '..', '..');
const OUT = path.join(repoRoot, 'docs', 'visual-validation');
const DESIGN_ROOT = path.join(workspaceRoot, 'uiux', 'stitch_sistema_de_reserva_de_salas');

const VIEWPORT = { width: 1280, height: 1024 };
const MOBILE = { width: 375, height: 812 };
const APP_URL = 'http://localhost:4173';
const MOCK_PASSWORD = 'demo';

function waitForPort(url, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      try {
        const res = await fetch(url);
        if (res.ok || res.status === 404) return resolve();
      } catch {
        /* aún no */
      }
      if (Date.now() - started > timeoutMs) return reject(new Error(`Timeout esperando ${url}`));
      setTimeout(tick, 300);
    };
    tick();
  });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const log = [];
  const info = (msg) => {
    console.log(msg);
    log.push(msg);
  };

  // 1. Arnés de contrato + servidor de preview (vite directo: hijo eliminable).
  const mock = spawn(process.execPath, [path.join(repoRoot, 'scripts', 'mock-api.mjs')], { stdio: 'ignore' });
  const preview = spawn(
    process.execPath,
    [path.join(repoRoot, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', '4173'],
    { cwd: repoRoot, stdio: 'ignore' },
  );
  const cleanup = () => {
    try { mock?.kill(); } catch { /* noop */ }
    try { preview?.kill(); } catch { /* noop */ }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => { cleanup(); process.exit(130); });

  try {
    await waitForPort('http://localhost:3000/health');
    await waitForPort(`${APP_URL}/`);
    info('arnés de contrato y preview listos');
  } catch (error) {
    cleanup();
    throw error;
  }

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT, locale: 'es' });
  const page = await context.newPage();
  const shot = async (name, opts = {}) => {
    await page.waitForTimeout(600); // fuentes/animaciones
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true, ...opts });
    info(`captura: ${name}.png`);
  };

  const loginAs = async (identifier) => {
    await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByTestId('login-identifier').fill(identifier);
    await page.getByTestId('login-password').fill(MOCK_PASSWORD);
    await page.getByTestId('login-submit').click();
    await page.waitForLoadState('networkidle');
  };

  try {
    // ---------- Pantalla 1: iniciar sesión ----------
    await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
    await shot('app-01-login-normal');

    // Credenciales incorrectas
    await page.getByTestId('login-identifier').fill('empleado@demo.local');
    await page.getByTestId('login-password').fill('clave-mala');
    await page.getByTestId('login-submit').click();
    await page.getByTestId('login-invalid').waitFor({ timeout: 5000 });
    await shot('app-01b-login-credenciales-incorrectas');

    // Sesión expirada (refresh consumido en el arnés: el arranque falla)
    await page.evaluate(() => {
      localStorage.setItem(
        'mrb.session.v1',
        JSON.stringify({ accessToken: 'x.y.z', refreshToken: 'rt-consumido', user: { employeeId: 'emp-001', displayName: 'Empleado Demo', role: 'employee' } }),
      );
    });
    await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
    await page.getByTestId('session-expired').waitFor({ timeout: 8000 });
    await shot('app-01c-login-sesion-expirada');
    await page.evaluate(() => localStorage.clear());

    // ---------- Login empleado ----------
    await loginAs('empleado@demo.local');
    await page.waitForURL('**/availability');
    await shot('app-02a-disponibilidad-inicial');

    // ---------- Pantalla 2: buscar disponibilidad ----------
    // Sin disponibilidad: el arnés deja todas las salas ocupadas 10:00–11:30Z.
    await page.getByTestId('availability-search').click();
    await page.getByTestId('empty-banner').waitFor({ timeout: 5000 });
    await shot('app-02b-disponibilidad-sin-resultado');

    // Disponibilidad parcial: el rango cruza el cierre (18:00 corporativo).
    await page.getByTestId('availability-end').fill('19:00');
    await page.getByTestId('availability-search').click();
    await page.getByTestId('partial-banner').waitFor({ timeout: 5000 });
    await shot('app-02c-disponibilidad-parcial');

    // Fuera de horario (sábado 19:00–20:00 → 400 Outside Hours).
    await page.getByTestId('availability-date').fill('2026-12-19');
    await page.getByTestId('availability-start').fill('19:00');
    await page.getByTestId('availability-end').fill('20:00');
    await page.getByTestId('availability-search').click();
    await page.getByTestId('outside-banner').waitFor({ timeout: 5000 });
    await shot('app-02d-disponibilidad-fuera-horario');

    // Resultados: lunes 2026-12-21, 14:00–15:30 corporativo.
    await page.getByTestId('availability-date').fill('2026-12-21');
    await page.getByTestId('availability-start').fill('14:00');
    await page.getByTestId('availability-end').fill('15:30');
    await page.getByTestId('availability-search').click();
    await page.getByTestId('results-section').waitFor({ timeout: 5000 });
    await shot('app-02e-disponibilidad-resultados');

    // ---------- Pantalla 4: confirmar reserva ----------
    await page.getByTestId(`room-reserve-${'11111111-1111-4111-8111-111111111111'}`).click();
    await page.waitForURL('**/book/new**');
    await shot('app-04a-confirmar-resumen');

    await page.getByTestId('booking-submit').click();
    await page.getByTestId('booking-confirmed').waitFor({ timeout: 5000 });
    await shot('app-04b-confirmar-reserva-exitosa');

    // Conflicto: intentar de nuevo la misma sala y franja (como cuando otro
    // empleado la reserva entre la búsqueda y la confirmación) → 409 con
    // sugerencias. Se entra por la URL de confirmación directamente.
    const conflictUrl = `${APP_URL}/book/new?roomId=${'11111111-1111-4111-8111-111111111111'}&start=${encodeURIComponent(
      '2026-12-21T20:00:00Z',
    )}&end=${encodeURIComponent('2026-12-21T21:30:00Z')}`;
    await page.goto(conflictUrl, { waitUntil: 'networkidle' });
    await page.getByTestId('booking-submit').click();
    await page.getByTestId('booking-conflict').waitFor({ timeout: 5000 });
    await shot('app-04c-confirmar-conflicto-sugerencias');

    // ---------- Pantalla 3: catálogo y detalle ----------
    await page.goto(`${APP_URL}/rooms`, { waitUntil: 'networkidle' });
    await shot('app-03a-catalogo');
    await page.getByTestId(`catalog-detail-${'11111111-1111-4111-8111-111111111111'}`).click();
    await page.waitForURL('**/rooms/**');
    await shot('app-03b-detalle-sala');

    // ---------- Pantalla 5: mis reservas ----------
    await page.goto(`${APP_URL}/my-bookings`, { waitUntil: 'networkidle' });
    await shot('app-05a-mis-reservas');
    // Diálogo de cancelación (reserva futura creada en el flujo).
    const cancelBtn = page.getByTestId('panel-cancel');
    if (await cancelBtn.count()) {
      await cancelBtn.click();
      await page.getByTestId('cancel-dialog').waitFor({ timeout: 5000 });
      await shot('app-05b-cancelar-dialogo');
      await page.getByTestId('cancel-dialog-confirm').click();
      await page.getByTestId('cancel-toast').waitFor({ timeout: 5000 });
      await shot('app-05c-cancelada-toast');
    }
    // Detalle de reserva (primera fila).
    const detailLink = page.locator('[data-testid^="my-booking-detail-"]').first();
    if (await detailLink.count()) {
      await detailLink.click();
      await page.waitForURL('**/my-bookings/**');
      await shot('app-05d-detalle-reserva');
    }

    // ---------- Cerrar sesión y entrar como admin ----------
    await page.getByTestId('logout').click();
    await page.waitForURL('**/login');
    await loginAs('admin-001');
    await page.waitForURL('**/admin/rooms');
    await shot('app-06a-gestion-salas');

    // Modal nueva sala
    await page.getByTestId('admin-rooms-new').click();
    await page.getByTestId('room-modal').waitFor({ timeout: 5000 });
    await shot('app-06b-nueva-sala-modal');
    await page.getByTestId('room-modal-close').click();

    // Desactivación bloqueada (Sala Roble tiene reserva futura del flujo).
    const deact = page.getByTestId(`admin-room-deactivate-${'11111111-1111-4111-8111-111111111111'}`);
    if (await deact.count()) {
      await deact.click();
      await page.getByTestId('deactivate-modal').waitFor({ timeout: 5000 });
      await page.getByTestId('deactivate-modal-confirm').click();
      await page.getByTestId('deactivate-blocked').waitFor({ timeout: 5000 });
      await shot('app-06c-desactivar-bloqueada');
      await page.locator('[data-testid="deactivate-modal-close"].btn-outline').click();
    }

    // ---------- Pantalla 7: todas las reservas ----------
    await page.goto(`${APP_URL}/admin/bookings`, { waitUntil: 'networkidle' });
    await shot('app-07a-todas-reservas');
    const adminCancel = page.locator('[data-testid^="admin-cancel-"]').first();
    if (await adminCancel.count()) {
      await adminCancel.click();
      await page.getByTestId('admin-cancel-dialog').waitFor({ timeout: 5000 });
      await shot('app-07b-cancelacion-admin-dialogo');
      await page.getByTestId('admin-cancel-back').click();
    }

    // ---------- Pantalla 8: auditoría ----------
    await page.goto(`${APP_URL}/admin/audit`, { waitUntil: 'networkidle' });
    await shot('app-08-auditoria');

    // ---------- Pantalla 9: horario laboral ----------
    await page.goto(`${APP_URL}/admin/config/business-hours`, { waitUntil: 'networkidle' });
    await shot('app-09-horario-laboral');

    // ---------- Pantalla 10: festivos ----------
    await page.goto(`${APP_URL}/admin/config/holidays`, { waitUntil: 'networkidle' });
    await shot('app-10-festivos');

    // ---------- Pantalla 11: límite de tasa ----------
    await page.goto(`${APP_URL}/admin/config/rate-limit`, { waitUntil: 'networkidle' });
    await shot('app-11-limite-tasa');

    // ---------- Comportamiento responsive (375×812) ----------
    const mobilePage = await browser.newPage({ viewport: MOBILE, locale: 'es' });
    await mobilePage.goto(`${APP_URL}/login`, { waitUntil: 'networkidle' });
    await mobilePage.getByTestId('login-identifier').fill('empleado@demo.local');
    await mobilePage.getByTestId('login-password').fill(MOCK_PASSWORD);
    await mobilePage.getByTestId('login-submit').click();
    await mobilePage.waitForURL('**/availability');
    await mobilePage.waitForTimeout(600);
    await mobilePage.screenshot({ path: path.join(OUT, 'app-12a-responsive-disponibilidad.png'), fullPage: true });
    info('captura: app-12a-responsive-disponibilidad.png');
    await mobilePage.goto(`${APP_URL}/my-bookings`, { waitUntil: 'networkidle' });
    await mobilePage.waitForTimeout(600);
    await mobilePage.screenshot({ path: path.join(OUT, 'app-12b-responsive-mis-reservas.png'), fullPage: true });
    info('captura: app-12b-responsive-mis-reservas.png');
    await mobilePage.close();

    // ---------- Diseños de referencia (./uiux/) ----------
    const designs = [
      ['1._iniciar_sesi_n', 'design-01-login'],
      ['2._buscar_disponibilidad_empleado', 'design-02-disponibilidad'],
      ['3._cat_logo_y_detalle_de_sala', 'design-03-catalogo'],
      ['4._confirmar_reserva', 'design-04-confirmar'],
      ['5._mis_reservas_y_detalle', 'design-05-mis-reservas'],
      ['6._gesti_n_de_salas_admin', 'design-06-gestion-salas'],
      ['7._todas_las_reservas_admin', 'design-07-todas-reservas'],
      ['8._auditor_a_admin', 'design-08-auditoria'],
      ['9._horario_laboral_admin', 'design-09-horario-laboral'],
    ];
    const designPage = await browser.newPage({ viewport: VIEWPORT, locale: 'es' });
    for (const [folder, name] of designs) {
      await designPage.goto(`file:///${path.join(DESIGN_ROOT, folder, 'code.html').replace(/\\/g, '/')}`, { waitUntil: 'networkidle' });
      await designPage.waitForTimeout(800);
      await designPage.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
      info(`captura: ${name}.png`);
    }
    await designPage.close();
  } finally {
    await browser.close();
    cleanup();
  }

  writeFileSync(path.join(OUT, 'capture-log.txt'), log.join('\n') + '\n', 'utf8');
  info('validación visual completada');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
