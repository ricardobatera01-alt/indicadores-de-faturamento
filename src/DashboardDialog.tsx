import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { billingDate, compareDemoRows } from "./demoState";
import type { FilterCubeRow } from "./filterCube";
import {
  operationForCompany,
  type Operation,
  type SnapshotComparison,
} from "./snapshotUpdate";
import { exportWorkbook, readDemoWorkbook, sampleUpdate } from "./workbooks";

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});
const pageSize = 30;

export function DashboardDialog({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={
        wide
          ? "shortcut-dialog demo-dialog demo-wide"
          : "shortcut-dialog demo-dialog"
      }
      aria-labelledby="demo-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
    >
      <header>
        <h2 id="demo-dialog-title">{title}</h2>
        <button
          type="button"
          className="close-dialog"
          aria-label="Fechar"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </header>
      <div className="demo-dialog-content">{children}</div>
    </dialog>
  );
}

export function Details({
  rows,
  label,
}: {
  rows: FilterCubeRow[];
  label: string;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const matching = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("pt-BR");
    return rows.filter((row) =>
      [
        row.client,
        row.company,
        row.invoiceNumber,
        row.municipality,
        operationForCompany(row.company),
      ].some((part) => part?.toLocaleLowerCase("pt-BR").includes(term)),
    );
  }, [query, rows]);
  const pages = Math.max(1, Math.ceil(matching.length / pageSize));
  const current = Math.min(page, pages);
  const subset = matching.slice((current - 1) * pageSize, current * pageSize);
  const total = matching.reduce((sum, row) => sum + row.gross, 0);

  async function download() {
    setBusy(true);
    setError("");
    try {
      await exportWorkbook(matching, "Faturamento_Demo.xlsx");
    } catch {
      setError("Não foi possível gerar a planilha.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="data-view">
      <div className="data-toolbar">
        <div>
          <strong>{label}</strong>
          <small>
            {matching.length.toLocaleString("pt-BR")} linhas •{" "}
            {money.format(total)}
          </small>
        </div>
        <label>
          <span>Pesquisar nas linhas</span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Nota, cliente, município…"
          />
        </label>
        <button
          type="button"
          className="export-excel"
          disabled={!matching.length || busy}
          onClick={download}
        >
          {busy ? "Gerando Excel…" : "Exportar Excel"}
        </button>
      </div>
      {error && (
        <p className="import-message error" role="alert">
          {error}
        </p>
      )}
      <div className="data-table-wrap">
        <table className="data-table demo-data-table">
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Empresa</th>
              <th scope="col">Operação</th>
              <th scope="col">Nota fiscal</th>
              <th scope="col">Cliente</th>
              <th scope="col">Tipo</th>
              <th scope="col">Valor bruto</th>
              <th scope="col">Valor líquido</th>
              <th scope="col">ISS</th>
              <th scope="col">Retenções</th>
            </tr>
          </thead>
          <tbody>
            {subset.map((row) => (
              <tr key={row.company + "|" + row.invoiceNumber}>
                <td>{billingDate(row).split("-").reverse().join("/")}</td>
                <td>{row.company}</td>
                <td>{operationForCompany(row.company)}</td>
                <td>{row.invoiceNumber}</td>
                <td>{row.client}</td>
                <td>{row.billing === "CONTRATO" ? "Contrato" : "Eventual"}</td>
                <td>{money.format(row.gross)}</td>
                <td>{money.format(row.net ?? 0)}</td>
                <td>{money.format(row.taxes ?? 0)}</td>
                <td>{money.format(row.withholdings ?? 0)}</td>
              </tr>
            ))}
            {!subset.length && (
              <tr>
                <td colSpan={10} className="data-empty">
                  Nenhuma nota encontrada.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="data-pagination">
        <small>
          Página {current} de {pages}
        </small>
        <div>
          <button
            type="button"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            Próxima
          </button>
        </div>
      </div>
    </div>
  );
}

export function ImportDemo({
  activeRows,
  onApply,
}: {
  activeRows: FilterCubeRow[];
  onApply: (rows: FilterCubeRow[], comparisons: SnapshotComparison[]) => void;
}) {
  const [operation, setOperation] = useState<Operation>("NORTE");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{
    rows: FilterCubeRow[];
    comparisons: SnapshotComparison[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);
  const changes = preview?.comparisons.some(
    (comparison) =>
      comparison.included || comparison.changed || comparison.removed,
  );

  function setPreviewRows(rows: FilterCubeRow[]) {
    setConfirmed(false);
    setApplied(false);
    setPreview({ rows, comparisons: compareDemoRows(activeRows, rows) });
  }

  async function review() {
    if (!file) return;
    setBusy(true);
    setError("");
    setPreview(null);
    try {
      setPreviewRows(await readDemoWorkbook(file));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível ler a planilha de exemplo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function downloadExample() {
    setBusy(true);
    setError("");
    try {
      await exportWorkbook(
        sampleUpdate(operation),
        "Financeiro_Demo_" + operation + ".xlsx",
      );
    } catch {
      setError("Não foi possível gerar a planilha de exemplo.");
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    if (!preview || !confirmed || !changes) return;
    try {
      onApply(preview.rows, preview.comparisons);
      setPreview(null);
      setApplied(true);
      setError("");
    } catch {
      setError("O navegador não conseguiu salvar a atualização nesta aba.");
    }
  }

  return (
    <section className="import-content demo-import">
      <p>
        Compare uma atualização fictícia com a base do painel. A confirmação
        substitui apenas os meses e operações da planilha.
      </p>
      <div className="demo-example-controls">
        <label>
          Operação do exemplo{" "}
          <select
            value={operation}
            onChange={(event) =>
              setOperation(event.target.value === "SUL" ? "SUL" : "NORTE")
            }
          >
            <option value="NORTE">Norte</option>
            <option value="SUL">Sul</option>
          </select>
        </label>
        <button
          type="button"
          className="export-excel"
          disabled={busy}
          onClick={downloadExample}
        >
          Baixar exemplo Excel
        </button>
        <button
          type="button"
          className="export-excel"
          disabled={busy}
          onClick={() => {
            setError("");
            setPreviewRows(sampleUpdate(operation));
          }}
        >
          Simular atualização
        </button>
      </div>
      <div className="demo-example-controls">
        <label>
          Planilha de demonstração{" "}
          <input
            type="file"
            accept=".xlsx"
            disabled={busy}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setApplied(false);
              setError("");
            }}
          />
        </label>
        <button
          type="button"
          className="export-excel"
          disabled={!file || busy}
          onClick={review}
        >
          {busy ? "Processando…" : "Comparar planilha"}
        </button>
      </div>
      {preview && (
        <section
          className="snapshot-preview"
          aria-label="Prévia da atualização"
        >
          <header>
            <div>
              <strong>Prévia da atualização</strong>
            </div>
            <span>{preview.rows.length} linhas na planilha</span>
          </header>
          {preview.comparisons.map((item) => (
            <article key={item.operation + "|" + item.year + "|" + item.month}>
              <div className="snapshot-period">
                <span>{item.operation}</span>
                <strong>
                  {item.month}/{item.year}
                </strong>
              </div>
              <div>
                <strong>
                  {money.format(item.previousGross)} →{" "}
                  {money.format(item.newGross)}
                </strong>
                <small>Variação {money.format(item.grossDifference)}</small>
              </div>
              <div className="snapshot-counts">
                <span>
                  {item.included}{" "}
                  {item.included === 1 ? "incluída" : "incluídas"}
                </span>
                <span>
                  {item.changed} {item.changed === 1 ? "alterada" : "alteradas"}
                </span>
                <span>
                  {item.removed} {item.removed === 1 ? "removida" : "removidas"}
                </span>
              </div>
            </article>
          ))}
          {changes ? (
            <>
              <label className="preview-confirmation">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                <span>
                  Conferi a prévia e quero atualizar esta demonstração.
                </span>
              </label>
              <button
                type="button"
                className="publish-button"
                disabled={!confirmed}
                onClick={apply}
              >
                Aplicar à demonstração
              </button>
            </>
          ) : (
            <p className="import-message" role="status">
              A base já contém essa atualização.
            </p>
          )}
        </section>
      )}
      {applied && (
        <p className="import-message success" role="status">
          Atualização aplicada nesta aba.
        </p>
      )}
      {error && (
        <p className="import-message error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export function History({
  entries,
  onReset,
}: {
  entries: { id: string; date: string; file: string; entries: number }[];
  onReset: () => void;
}) {
  const [error, setError] = useState("");
  return (
    <div className="demo-history">
      <article className="history-card">
        <strong>Base fictícia inicial</strong>
        <span>Dados de exemplo de 2023 a 2025.</span>
      </article>
      {entries.map((entry) => (
        <article className="history-card" key={entry.id}>
          <strong>{entry.file}</strong>
          <span>
            {dateTime.format(new Date(entry.date))} • {entry.entries} linhas
          </span>
        </article>
      ))}
      {entries.length > 0 && (
        <button
          type="button"
          className="export-excel"
          onClick={() => {
            try {
              onReset();
            } catch {
              setError("Não foi possível restaurar os dados nesta aba.");
            }
          }}
        >
          Restaurar base fictícia inicial
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
