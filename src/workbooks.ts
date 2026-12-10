import { billingDate } from "./demoState";
import { clientNames, filterCube, type FilterCubeRow } from "./filterCube";
import { operationForCompany, type Operation } from "./snapshotUpdate";

const columns = [
  ["date", "Data"],
  ["company", "Empresa"],
  ["invoiceNumber", "Nota fiscal"],
  ["billing", "Tipo faturamento"],
  ["receipt", "Tipo recebimento"],
  ["invoice", "Tipo nota"],
  ["client", "Cliente"],
  ["municipality", "Município"],
  ["state", "UF"],
  ["clientType", "Tipo cliente"],
  ["gross", "Valor bruto"],
  ["net", "Valor líquido"],
  ["taxes", "ISS"],
  ["issRetained", "ISS retido"],
  ["pisRetained", "PIS retido"],
  ["cofinsRetained", "COFINS retido"],
  ["csllRetained", "CSLL retido"],
  ["irRetained", "IR retido"],
  ["inssRetained", "INSS retido"],
] as const;

const companyNames = ["ALFA", "BETA", "GAMA"] as const;
const cityNames = [
  "Município A",
  "Município B",
  "Município C",
  "Município D",
] as const;
const states = ["UF A", "UF B"] as const;
const retentionKeys = [
  "issRetained",
  "pisRetained",
  "cofinsRetained",
  "csllRetained",
  "irRetained",
  "inssRetained",
] as const;
const cents = (value: number) => Math.round(value * 100);

export async function exportWorkbook(rows: FilterCubeRow[], filename: string) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Indicadores de Faturamento — Demo";
  const sheet = workbook.addWorksheet("Faturamento", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = columns.map(([key, header], index) => ({
    key,
    header,
    width: Math.max(header.length + 4, key === "invoiceNumber" ? 25 : 16),
    style: index >= 10 ? { numFmt: '"R$" #,##0.00' } : undefined,
  }));
  sheet.getRow(1).height = 24;
  sheet.getRow(1).eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF08783C" },
    };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { vertical: "middle" };
  });
  sheet.autoFilter = { from: "A1", to: "S1" };
  rows.forEach((row) => {
    sheet.addRow({ ...row, date: billingDate(row) });
  });

  const data = new Uint8Array(await workbook.xlsx.writeBuffer());
  const blob = new Blob([data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readDemoWorkbook(file: File): Promise<FilterCubeRow[]> {
  if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 2_000_000) {
    throw new Error("Selecione uma planilha .xlsx de até 2 MB.");
  }

  const { readSheet } = await import("read-excel-file/browser");
  const [header, ...data] = await readSheet(file);
  if (
    header?.length !== columns.length ||
    columns.some(([, label], index) => header[index] !== label)
  ) {
    throw new Error("O cabeçalho não corresponde ao modelo da demonstração.");
  }
  if (!data.length || data.length > 2_500) {
    throw new Error("A planilha deve conter de 1 a 2.500 linhas de dados.");
  }

  const seen = new Set<string>();
  return data.map((cells, index) => {
    const rowNumber = index + 2;
    const [
      rawDate,
      rawCompany,
      rawNote,
      rawBilling,
      rawReceipt,
      rawInvoice,
      rawClient,
      rawCity,
      rawState,
      rawType,
      gross,
      net,
      taxes,
      issRetained,
      pisRetained,
      cofinsRetained,
      csllRetained,
      irRetained,
      inssRetained,
    ] = cells;
    const date =
      typeof rawDate === "string"
        ? rawDate.trim()
        : rawDate instanceof Date && Number.isFinite(rawDate.getTime())
          ? rawDate.toISOString().slice(0, 10)
          : "";
    const company = companyNames.find((name) => name === rawCompany);
    const municipality = cityNames.find((name) => name === rawCity);
    const state = states.find((name) => name === rawState);
    const parsedDate = new Date(date + "T00:00:00Z");
    if (
      !/^20[2-9]\d-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      throw new Error(
        "Linha " +
          rowNumber +
          ": informe uma data válida no formato AAAA-MM-DD.",
      );
    }
    const notePrefix =
      "DEMO-" +
      date.slice(0, 7).replace("-", "") +
      "-" +
      (company ? companyNames.indexOf(company) + 1 : 0) +
      "-";
    if (
      !company ||
      typeof rawNote !== "string" ||
      !rawNote.startsWith(notePrefix) ||
      !/^\d{3}$/.test(rawNote.slice(notePrefix.length)) ||
      typeof rawClient !== "string" ||
      !clientNames.includes(rawClient) ||
      !municipality ||
      !state
    ) {
      throw new Error(
        "Linha " +
          rowNumber +
          ": use somente empresas, notas, clientes e localidades do exemplo.",
      );
    }
    if (
      (rawBilling !== "CONTRATO" && rawBilling !== "EVENTUAL") ||
      (rawReceipt !== "BOLETO" && rawReceipt !== "CARTEIRA") ||
      (rawInvoice !== "SERVICO" && rawInvoice !== "MANUAL") ||
      (rawType !== "PJ" && rawType !== "PF")
    ) {
      throw new Error(
        "Linha " + rowNumber + ": há uma categoria fora da lista do modelo.",
      );
    }
    const noteKey = company + "|" + rawNote;
    if (seen.has(noteKey))
      throw new Error(
        "Linha " + rowNumber + ": nota repetida para a mesma empresa.",
      );
    seen.add(noteKey);

    const financials = [
      gross,
      net,
      taxes,
      issRetained,
      pisRetained,
      cofinsRetained,
      csllRetained,
      irRetained,
      inssRetained,
    ];
    if (
      !financials.every(
        (value): value is number =>
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= 0 &&
          value <= 10_000_000,
      )
    ) {
      throw new Error(
        "Linha " +
          rowNumber +
          ": preencha os valores com números positivos ou zero.",
      );
    }
    const [grossCents, netCents, taxesCents, ...retained] =
      financials.map(cents);
    const withholdings = retained.reduce((sum, value) => sum + value, 0);
    if (grossCents !== netCents + withholdings) {
      throw new Error(
        "Linha " +
          rowNumber +
          ": o bruto deve ser igual ao líquido mais as retenções.",
      );
    }
    const [year, month, day] = date.split("-");
    return {
      year: Number(year),
      month,
      day: Number(day),
      company,
      invoiceNumber: rawNote,
      billing: rawBilling,
      receipt: rawReceipt,
      invoice: rawInvoice,
      client: rawClient,
      municipality,
      state,
      clientType: rawType,
      gross: grossCents / 100,
      net: netCents / 100,
      taxes: taxesCents / 100,
      withholdings: withholdings / 100,
      ...Object.fromEntries(
        retentionKeys.map((key, i) => [key, retained[i] / 100]),
      ),
      records: 1,
    };
  });
}

export function sampleUpdate(operation: Operation) {
  const rows = filterCube.filter(
    (row) =>
      row.year === 2025 &&
      row.month === "11" &&
      operationForCompany(row.company) === operation,
  );
  const [first, , ...remaining] = rows;
  const revised = {
    ...first,
    gross: (cents(first.gross) + 48_500) / 100,
    net: (cents(first.net ?? 0) + 48_500) / 100,
  };
  const extra = {
    ...first,
    day: 18,
    invoiceNumber:
      "DEMO-202511-" + (operation === "NORTE" ? "1" : "3") + "-099",
  };
  return [revised, ...remaining, extra];
}
