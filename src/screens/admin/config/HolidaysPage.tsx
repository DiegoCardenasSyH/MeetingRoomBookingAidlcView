/*
 * HolidaysPage — pantalla 10 "Festivos" (FR9.2, nueva — decisión Q1).
 * Sigue el design system de ./uiux/: tarjeta de alta, tabla de festivos y
 * diálogos del sistema para editar/eliminar. Alta por fecha = upsert
 * (POST), edición = PUT ?date=, baja = DELETE ?date= (204).
 */
import { useCallback, useEffect, useState } from 'react';
import { isApiError } from '../../../api/errorTypes';
import type { Holiday } from '../../../types/api';
import { configApi } from '../../../api/config';
import { ErrorAlert, PageState, Toast } from '../../../components/PageState';
import { Modal } from '../../../components/Modal';
import { Icon } from '../../../components/Icon';
import { formatWallDateLabel } from '../../../lib/tz';

type ListStatus = 'loading' | 'ready' | 'error';

export function HolidaysPage() {
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [status, setStatus] = useState<ListStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Alta
  const [newDate, setNewDate] = useState('');
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Edición
  const [editTarget, setEditTarget] = useState<Holiday | null>(null);
  const [editName, setEditName] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Baja
  const [deleteTarget, setDeleteTarget] = useState<Holiday | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const result = await configApi.listHolidays();
      setHolidays([...result.holidays].sort((a, b) => a.date.localeCompare(b.date)));
      setStatus('ready');
    } catch (err) {
      setError(isApiError(err) ? err.userMessage : 'No se pudo cargar el calendario de festivos.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addHoliday = async () => {
    setAddError(null);
    setToast(null);
    if (!newDate || !newName.trim()) {
      setAddError('Indica la fecha y el nombre del festivo.');
      return;
    }
    setSaving(true);
    try {
      await configApi.upsertHoliday({ date: newDate, name: newName.trim() });
      setToast(`Festivo guardado para el ${formatWallDateLabel(newDate)}.`);
      setNewDate('');
      setNewName('');
      await load();
    } catch (err) {
      setAddError(isApiError(err) ? err.userMessage : 'No se pudo guardar el festivo.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (holiday: Holiday) => {
    setEditTarget(holiday);
    setEditName(holiday.name);
  };

  const saveEdit = async () => {
    if (!editTarget) return;
    setEditSaving(true);
    try {
      await configApi.renameHoliday(editTarget.date, editName.trim());
      setToast('Festivo actualizado.');
      setEditTarget(null);
      await load();
    } catch (err) {
      setToast(null);
      setError(isApiError(err) ? err.userMessage : 'No se pudo actualizar el festivo.');
      setStatus('error');
      setEditTarget(null);
    } finally {
      setEditSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteSaving(true);
    try {
      await configApi.deleteHoliday(deleteTarget.date);
      setToast('Festivo eliminado.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setToast(null);
      setError(isApiError(err) ? err.userMessage : 'No se pudo eliminar el festivo.');
      setStatus('error');
      setDeleteTarget(null);
    } finally {
      setDeleteSaving(false);
    }
  };

  return (
    <div className="page-container-narrow">
      <header className="page-header">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Festivos</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Calendario de festivos corporativos: no se pueden reservar salas esos días.
          </p>
        </div>
      </header>

      {toast ? <Toast message={toast} testId="holidays-toast" /> : null}
      {status === 'error' && error ? <ErrorAlert message={error} testId="holidays-error" /> : null}
      {status === 'error' ? (
        <button type="button" className="btn btn-outline" style={{ alignSelf: 'flex-start' }} onClick={() => void load()} data-testid="holidays-retry">
          Reintentar
        </button>
      ) : null}

      {status === 'loading' ? (
        <PageState variant="loading" title="Cargando festivos…" testId="holidays-loading" />
      ) : status === 'ready' ? (
        <>
          <form
            className="section-card"
            onSubmit={(e) => {
              e.preventDefault();
              void addHoliday();
            }}
          >
            <h2 className="t-title-md c-on-surface" style={{ margin: 0 }}>Añadir festivo</h2>
            <div className="grid cols-2">
              <label className="field">
                <span className="field-label">Fecha *</span>
                <input
                  type="date"
                  className="input input-tabular"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  data-testid="holiday-date"
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">Nombre *</span>
                <input
                  type="text"
                  className="input"
                  placeholder="Ej. Día de la Independencia"
                  maxLength={200}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  data-testid="holiday-name"
                  required
                />
              </label>
            </div>
            {addError ? (
              <p className="t-body-sm c-error" style={{ margin: 0 }} data-testid="holiday-add-error">
                {addError}
              </p>
            ) : null}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving} data-testid="holiday-add">
                <Icon name="add" size={18} />
                <span>{saving ? 'Guardando…' : 'Añadir festivo'}</span>
              </button>
            </div>
          </form>

          {holidays.length === 0 ? (
            <PageState
              variant="empty"
              icon="event_available"
              title="No hay festivos configurados"
              text="Añade los días festivos del calendario corporativo con el formulario de arriba."
              testId="holidays-empty"
            />
          ) : (
            <div className="table-wrap">
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Nombre</th>
                      <th scope="col" className="cell-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holidays.map((holiday) => (
                      <tr key={holiday.date} data-testid={`holiday-row-${holiday.date}`}>
                        <td className="t-label-lg c-on-surface tabular">{formatWallDateLabel(holiday.date)}</td>
                        <td className="t-body-md c-on-surface">{holiday.name}</td>
                        <td className="cell-right">
                          <div className="row-actions">
                            <button type="button" className="btn-link" onClick={() => openEdit(holiday)} data-testid={`holiday-edit-${holiday.date}`}>
                              Editar
                            </button>
                            <button
                              type="button"
                              className="btn-link btn-link-danger"
                              onClick={() => setDeleteTarget(holiday)}
                              data-testid={`holiday-delete-${holiday.date}`}
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}

      <Modal
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        labelledBy="holiday-edit-title"
        title="Editar festivo"
        subtitle={editTarget ? formatWallDateLabel(editTarget.date) : undefined}
        testId="holiday-edit-modal"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setEditTarget(null)} data-testid="holiday-edit-back">
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void saveEdit()} disabled={editSaving} data-testid="holiday-edit-save">
              {editSaving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </>
        }
      >
        <label className="field">
          <span className="field-label">Nombre del festivo *</span>
          <input
            type="text"
            className="input"
            maxLength={200}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            data-testid="holiday-edit-name"
            required
          />
        </label>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        labelledBy="holiday-delete-title"
        title="¿Eliminar este festivo?"
        subtitle="Ese día volverá a estar disponible para reservas según el horario laboral."
        testId="holiday-delete-modal"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} data-testid="holiday-delete-back">
              Volver
            </button>
            <button
              type="button"
              className="btn btn-error"
              onClick={() => void confirmDelete()}
              disabled={deleteSaving}
              data-testid="holiday-delete-confirm"
            >
              {deleteSaving ? 'Eliminando…' : 'Eliminar festivo'}
            </button>
          </>
        }
      >
        {deleteTarget ? (
          <p className="t-body-md c-on-surface" style={{ margin: 0 }}>
            <strong>{formatWallDateLabel(deleteTarget.date)}</strong> · {deleteTarget.name}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
