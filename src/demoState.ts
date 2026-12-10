import { filterCube, type FilterCubeRow } from "./filterCube";
import {
  compareSnapshots,
  mergeSnapshots,
  scopesForRows,
} from "./snapshotUpdate";

type HistoryEntry = { id: string; date: string; file: string; entries: number };
type DemoState = { overlay: FilterCubeRow[]; history: HistoryEntry[] };

const storageKey = "indicadores-demo-v1";
export const initialState: DemoState = { overlay: [], history: [] };

export function readDemoState(): DemoState {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw) {
      const state = JSON.parse(raw);
      if (Array.isArray(state.overlay) && Array.isArray(state.history))
        return state;
    }
  } catch {
    // A demonstração continua disponível se o navegador restringir o armazenamento.
  }
  return initialState;
}

export function saveDemoState(state: DemoState) {
  sessionStorage.setItem(storageKey, JSON.stringify(state));
}

export function baseFor(state: DemoState) {
  return mergeSnapshots(filterCube, state.overlay);
}

export function compareDemoRows(base: FilterCubeRow[], rows: FilterCubeRow[]) {
  return scopesForRows(rows).map((scope) =>
    compareSnapshots(base, rows, scope),
  );
}

export function applyDemoRows(
  state: DemoState,
  rows: FilterCubeRow[],
  comparisons: ReturnType<typeof compareDemoRows>,
) {
  const next: DemoState = {
    overlay: mergeSnapshots(state.overlay, rows),
    history: [
      {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        file:
          "Financeiro_Demo_" +
          [...new Set(comparisons.map((scope) => scope.operation))].join("_") +
          ".xlsx",
        entries: rows.length,
      },
      ...state.history,
    ].slice(0, 20),
  };
  saveDemoState(next);
  return next;
}

export function summarizeDemoRows(rows: FilterCubeRow[]) {
  const clients = new Set<string>();
  const months = new Map<number, Set<string>>();
  let lastDate = "";
  for (const row of rows) {
    clients.add(row.client);
    const year = months.get(row.year) ?? new Set<string>();
    year.add(row.month);
    months.set(row.year, year);
    const date = billingDate(row);
    if (date > lastDate) lastDate = date;
  }
  return {
    clients: [...clients].sort(),
    periods: [...months]
      .sort(([a], [b]) => a - b)
      .map(([year, values]) => ({
        year,
        months: [...values].sort(),
      })),
    lastDate,
  };
}

export function billingDate(row: FilterCubeRow) {
  return [row.year, row.month, String(row.day).padStart(2, "0")].join("-");
}
