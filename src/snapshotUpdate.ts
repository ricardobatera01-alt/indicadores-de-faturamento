import type { FilterCubeRow } from "./filterCube";

export type Operation = "NORTE" | "SUL";
export type SnapshotScope = {
  operation: Operation;
  year: number;
  month: string;
};
export type NoteChange = {
  invoiceNumber: string;
  company: FilterCubeRow["company"];
  client: string;
  date: string;
  oldGross?: number;
  newGross?: number;
};
export type SnapshotComparison = SnapshotScope & {
  previousGross: number;
  newGross: number;
  grossDifference: number;
  previousRows: number;
  newRows: number;
  included: number;
  changed: number;
  removed: number;
  unchanged: number;
  previousIdentified: number;
  newIdentified: number;
  previousPendingFiscalRecords: number;
  pendingFiscalRecords: number;
  pendingIncluded: number;
  pendingResolved: number;
  pendingChanged: number;
  pendingUnchanged: number;
  details: {
    included: NoteChange[];
    changed: NoteChange[];
    removed: NoteChange[];
  };
};

export const operationForCompany = (
  company: FilterCubeRow["company"],
): Operation => (company === "GAMA" ? "SUL" : "NORTE");
export const scopeKey = (scope: SnapshotScope) =>
  `${scope.operation}|${scope.year}|${scope.month}`;
export const rowScopeKey = (row: FilterCubeRow) =>
  scopeKey({
    operation: operationForCompany(row.company),
    year: row.year,
    month: row.month,
  });

export function scopesForRows(rows: FilterCubeRow[]) {
  const scopes = new Map<string, SnapshotScope>();
  rows.forEach((row) => {
    const scope = {
      operation: operationForCompany(row.company),
      year: row.year,
      month: row.month,
    };
    scopes.set(scopeKey(scope), scope);
  });
  return [...scopes.values()].sort(
    (a, b) =>
      a.year - b.year ||
      a.month.localeCompare(b.month) ||
      a.operation.localeCompare(b.operation),
  );
}

export function mergeSnapshots(
  baseRows: FilterCubeRow[],
  newRows: FilterCubeRow[],
) {
  const affected = new Set(scopesForRows(newRows).map(scopeKey));
  return [
    ...baseRows.filter((row) => !affected.has(rowScopeKey(row))),
    ...newRows,
  ];
}

type NoteSummary = {
  invoiceNumber: string;
  company: FilterCubeRow["company"];
  client: string;
  date: string;
  gross: number;
  signature: string;
};
function identifiedNotes(rows: FilterCubeRow[]) {
  const notes = new Map<string, NoteSummary>();
  rows.forEach((row) => {
    if (row.pendingFiscal) return;
    const invoiceNumber = String(row.invoiceNumber ?? "").trim();
    if (!invoiceNumber) return;
    const key = `${row.company}|${invoiceNumber.replace(/\s+/g, "").toUpperCase()}`;
    const date = `${row.year}-${row.month}-${String(row.day).padStart(2, "0")}`;
    const signature = [
      date,
      row.client,
      row.billing,
      row.receipt,
      row.invoice,
      row.municipality,
      row.state,
      row.clientType,
      row.net ?? "",
      row.taxes ?? "",
      row.issRetained ?? "",
      row.pisRetained ?? "",
      row.cofinsRetained ?? "",
      row.csllRetained ?? "",
      row.irRetained ?? "",
      row.inssRetained ?? "",
    ].join("|");
    const existing = notes.get(key);
    if (existing) {
      existing.gross += row.gross;
      existing.signature = [...existing.signature.split("#"), signature]
        .sort()
        .join("#");
    } else
      notes.set(key, {
        invoiceNumber,
        company: row.company,
        client: row.client,
        date,
        gross: row.gross,
        signature,
      });
  });
  return notes;
}

const change = (
  note: NoteSummary,
  values: { oldGross?: number; newGross?: number },
): NoteChange => ({
  invoiceNumber: note.invoiceNumber,
  company: note.company,
  client: note.client,
  date: note.date,
  ...values,
});

type PendingSummary = { recordId: string; signature: string };
function pendingRecords(rows: FilterCubeRow[]) {
  const pending = new Map<string, PendingSummary>();
  rows
    .filter((row) => row.pendingFiscal)
    .forEach((row, index) => {
      const recordId = String(
        row.recordId ?? `${rowScopeKey(row)}|fallback|${index}`,
      );
      const signature = [
        row.year,
        row.month,
        row.day,
        row.company,
        row.client,
        row.invoiceNumber ?? "",
        row.gross,
        row.pendingReason ?? "",
      ].join("|");
      pending.set(recordId, { recordId, signature });
    });
  return pending;
}

export function compareSnapshots(
  previousRows: FilterCubeRow[],
  newRows: FilterCubeRow[],
  scope: SnapshotScope,
): SnapshotComparison {
  const previous = previousRows.filter(
    (row) => rowScopeKey(row) === scopeKey(scope),
  );
  const next = newRows.filter((row) => rowScopeKey(row) === scopeKey(scope));
  const oldNotes = identifiedNotes(previous),
    newNotes = identifiedNotes(next);
  const oldPending = pendingRecords(previous),
    newPending = pendingRecords(next);
  let included = 0,
    changed = 0,
    removed = 0,
    unchanged = 0;
  let pendingIncluded = 0,
    pendingResolved = 0,
    pendingChanged = 0,
    pendingUnchanged = 0;
  const details: {
    included: NoteChange[];
    changed: NoteChange[];
    removed: NoteChange[];
  } = { included: [], changed: [], removed: [] };
  newNotes.forEach((note, key) => {
    const old = oldNotes.get(key);
    if (!old) {
      included += 1;
      if (details.included.length < 8)
        details.included.push(change(note, { newGross: note.gross }));
      return;
    }
    const sameGross = Math.abs(old.gross - note.gross) < 0.005;
    if (sameGross && old.signature === note.signature) unchanged += 1;
    else {
      changed += 1;
      if (details.changed.length < 8)
        details.changed.push(
          change(note, { oldGross: old.gross, newGross: note.gross }),
        );
    }
  });
  oldNotes.forEach((note, key) => {
    if (!newNotes.has(key)) {
      removed += 1;
      if (details.removed.length < 8)
        details.removed.push(change(note, { oldGross: note.gross }));
    }
  });
  newPending.forEach((record, key) => {
    const old = oldPending.get(key);
    if (!old) pendingIncluded += 1;
    else if (old.signature === record.signature) pendingUnchanged += 1;
    else pendingChanged += 1;
  });
  oldPending.forEach((_, key) => {
    if (!newPending.has(key)) pendingResolved += 1;
  });
  const previousGross = previous.reduce((sum, row) => sum + row.gross, 0),
    newGross = next.reduce((sum, row) => sum + row.gross, 0);
  return {
    ...scope,
    previousGross,
    newGross,
    grossDifference: newGross - previousGross,
    previousRows: previous.reduce((sum, row) => sum + (row.records ?? 1), 0),
    newRows: next.reduce((sum, row) => sum + (row.records ?? 1), 0),
    included,
    changed,
    removed,
    unchanged,
    previousIdentified: oldNotes.size,
    newIdentified: newNotes.size,
    previousPendingFiscalRecords: oldPending.size,
    pendingFiscalRecords: newPending.size,
    pendingIncluded,
    pendingResolved,
    pendingChanged,
    pendingUnchanged,
    details,
  };
}
