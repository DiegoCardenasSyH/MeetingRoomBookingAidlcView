/*
 * Pagination — paginación del design system ("Mostrando a–b de N · Página p de P"
 * + botones Anterior/Siguiente; opcionalmente botones numerados).
 */
export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  itemNoun?: string;
  numbered?: boolean;
  testId?: string;
}

function totalPages(pageSize: number, total: number): number {
  return Math.max(Math.ceil(total / Math.max(pageSize, 1)), 1);
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  itemNoun = 'reservas',
  numbered = false,
  testId,
}: PaginationProps) {
  const pages = totalPages(pageSize, total);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const prev = () => onPageChange(Math.max(page - 1, 1));
  const next = () => onPageChange(Math.min(page + 1, pages));

  // Ventana de páginas numeradas centrada en la actual (máximo 5 botones).
  const numbers: number[] = [];
  if (numbered) {
    const window = 5;
    const start = Math.max(1, Math.min(page - Math.floor(window / 2), pages - window + 1));
    for (let p = start; p <= Math.min(start + window - 1, pages); p += 1) numbers.push(p);
  }

  return (
    <div className="pagination" data-testid={testId}>
      <span className="t-body-sm c-muted tabular">
        Mostrando {from}–{to} de {total} {itemNoun} · Página {page} de {pages}
      </span>
      <div className="page-btn-group">
        <button
          type="button"
          className="page-btn"
          disabled={page <= 1}
          onClick={prev}
          data-testid={testId ? `${testId}-prev` : undefined}
        >
          Anterior
        </button>
        {numbers.map((p) => (
          <button
            key={p}
            type="button"
            className={`page-btn tabular${p === page ? ' active' : ''}`}
            onClick={() => (p === page ? undefined : onPageChange(p))}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          className="page-btn"
          disabled={page >= pages}
          onClick={next}
          data-testid={testId ? `${testId}-next` : undefined}
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}
