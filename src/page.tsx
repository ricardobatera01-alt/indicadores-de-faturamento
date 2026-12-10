import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { FilterCubeRow } from "./filterCube";
import {
  DashboardDialog,
  Details,
  History,
  ImportDemo,
} from "./DashboardDialog";
import {
  applyDemoRows,
  baseFor,
  initialState,
  readDemoState,
  saveDemoState,
  summarizeDemoRows,
} from "./demoState";
import {
  operationForCompany,
  type Operation,
  type SnapshotComparison,
} from "./snapshotUpdate";

type Company = "ALFA" | "BETA" | "GAMA";
type BillingType = "CONTRATO" | "EVENTUAL";
type ReceiptType = "BOLETO" | "CARTEIRA";
type ClientType = "PJ" | "PF";
type MonthlyRow = {
  periodKey: string;
  year: number;
  month: string;
  label: string;
} & Record<Company, number>;
type FilterPopoverName = "months" | "years" | null;
type DialogMode =
  | "Atualizar faturamento"
  | "Histórico"
  | "Notas e linhas"
  | "Auditoria"
  | "Diagnóstico"
  | "Avisos por e-mail";
type Detail = { label: string; rows: FilterCubeRow[] };

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const axisNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const compact = (value: number) =>
  `${(value / 1000).toFixed(1).replace(".", ",")} mil`;
const dailyTotalLabel = (value: number) =>
  value >= 1000
    ? `${Math.round(value / 1000)}k`
    : Math.round(value).toLocaleString("pt-BR");

const colors: Record<Company, string> = {
  ALFA: "#12ef66",
  BETA: "#ff9b22",
  GAMA: "#3277ff",
};
const allCompanies: Company[] = ["ALFA", "BETA", "GAMA"];
const allOperations: Operation[] = ["NORTE", "SUL"];
const allBillingTypes: BillingType[] = ["CONTRATO", "EVENTUAL"];
const allReceiptTypes: ReceiptType[] = ["BOLETO", "CARTEIRA"];
const allClientTypes: ClientType[] = ["PJ", "PF"];
const shortcuts = [
  { icon: "▦", label: "Visão geral" },
  { icon: "⇧", label: "Atualizar faturamento" },
  { icon: "◷", label: "Histórico" },
  { icon: "≡", label: "Notas e linhas" },
  { icon: "◎", label: "Auditoria" },
  { icon: "✓", label: "Diagnóstico" },
  { icon: "✉", label: "Avisos por e-mail" },
] as const;
const operationFor = operationForCompany;
const toggleItem = <T extends string>(current: T[], item: T) =>
  current.includes(item)
    ? current.filter((value) => value !== item)
    : [...current, item];

const monthLabels: Record<string, string> = {
  "01": "01_jan",
  "02": "02_fev",
  "03": "03_mar",
  "04": "04_abr",
  "05": "05_mai",
  "06": "06_jun",
  "07": "07_jul",
  "08": "08_ago",
  "09": "09_set",
  "10": "10_out",
  "11": "11_nov",
  "12": "12_dez",
};
function DemoMark() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="7" fill="#08783C" />
      <path
        d="M9 25V19M17 25V15M25 25V10"
        stroke="#E3FFE9"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
function Legend({ companies }: { companies: Company[] }) {
  return (
    <div className="legend">
      {companies.map((company) => (
        <span key={company}>
          <i style={{ background: colors[company] }} />
          {company}
        </span>
      ))}
    </div>
  );
}

function KpiCard({
  label,
  value,
  description,
  detail,
}: {
  label: string;
  value: string | number;
  description: string;
  detail?: string;
}) {
  return (
    <article className={detail ? "kpi-card has-visible-detail" : "kpi-card"}>
      <div className="kpi-label">
        <span>{label}</span>
        <button
          type="button"
          aria-label={`Explicação: ${label}`}
          aria-describedby={`kpi-${label.replace(/\s+/g, "-").toLowerCase()}`}
        >
          i
        </button>
      </div>
      <strong>{value}</strong>
      {detail && <small className="kpi-detail">{detail}</small>}
      <p
        className="kpi-tooltip"
        id={`kpi-${label.replace(/\s+/g, "-").toLowerCase()}`}
        role="tooltip"
      >
        {description}
      </p>
    </article>
  );
}

function LineChart({
  companies,
  operations,
  rows,
  groupTotal = false,
  onPointSelect,
}: {
  companies: Company[];
  operations?: Operation[];
  rows: MonthlyRow[];
  groupTotal?: boolean;
  onPointSelect?: (
    series: Company | Operation | "GRUPO",
    period: MonthlyRow,
  ) => void;
}) {
  const operation = Boolean(operations);
  const denseAnnualView = rows.length >= 10;
  const companyView = !operation && !groupTotal;
  const series: (Company | Operation | "GRUPO")[] = groupTotal
    ? companies.length
      ? ["GRUPO"]
      : []
    : (operations ?? companies);
  const width = 900,
    height = denseAnnualView ? 320 : 286,
    left = 68,
    right = companyView ? 54 : 28,
    top = denseAnnualView ? 34 : 32,
    bottom = 40;
  const x = (index: number) =>
    left + (index / Math.max(rows.length - 1, 1)) * (width - left - right);
  const seriesColor: Record<string, string> = groupTotal
    ? { GRUPO: "#dfff20" }
    : operation
      ? { NORTE: "#12ef66", SUL: "#3277ff" }
      : colors;
  const seriesValues = series.map((key) => ({
    key,
    values: rows.map((row) =>
      key === "NORTE"
        ? row.ALFA + row.BETA
        : key === "SUL"
          ? row.GAMA
          : key === "GRUPO"
            ? companies.reduce((sum, company) => sum + row[company], 0)
            : row[key],
    ),
  }));
  const maxValue = Math.max(...seriesValues.flatMap(({ values }) => values), 1);
  const magnitude = 10 ** Math.floor(Math.log10(maxValue));
  const normalized = maxValue / magnitude;
  const factor =
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((item) => item >= normalized) ??
    10;
  const ceiling = Math.max(1000, factor * magnitude);
  const y = (value: number) =>
    top + (1 - Math.min(value, ceiling) / ceiling) * (height - top - bottom);
  const plotted = seriesValues.map(({ key, values }) => ({
    key,
    points: values.map((value, index) => ({ x: x(index), y: y(value), value })),
  }));
  const labelPositions = new Map<string, number>();
  if (companyView) {
    type LabelBox = {
      left: number;
      right: number;
      top: number;
      bottom: number;
    };
    const placed: LabelBox[] = [];
    const minLabelY = top + 12,
      maxLabelY = height - bottom - 5;
    rows.forEach((_, index) => {
      const ranked = plotted
        .map((line) => ({ line, point: line.points[index] }))
        .sort((a, b) => a.point.y - b.point.y);
      const placementOrder =
        ranked.length > 2
          ? [ranked[0], ranked[ranked.length - 1], ...ranked.slice(1, -1)]
          : ranked;
      placementOrder.forEach(({ line: { key }, point }) => {
        const rank = ranked.findIndex((item) => item.line.key === key);
        const gapAbove =
          rank > 0
            ? point.y - ranked[rank - 1].point.y
            : Number.POSITIVE_INFINITY;
        const gapBelow =
          rank < ranked.length - 1
            ? ranked[rank + 1].point.y - point.y
            : Number.POSITIVE_INFINITY;
        let offsets: number[] = [];
        if (rank === 0)
          offsets = Array.from({ length: 7 }, (_, step) => -26 - step * 12);
        else if (rank === ranked.length - 1)
          offsets = Array.from({ length: 7 }, (_, step) => 38 + step * 12);
        else {
          const aboveRange: [number, number] = [-gapAbove + 21, -11],
            belowRange: [number, number] = [21, gapBelow - 11];
          const aboveFits = aboveRange[0] <= aboveRange[1],
            belowFits = belowRange[0] <= belowRange[1];
          const aboveCenter = (aboveRange[0] + aboveRange[1]) / 2,
            belowCenter = (belowRange[0] + belowRange[1]) / 2;
          const aboveCandidates = aboveFits
            ? [
                aboveCenter,
                Math.max(aboveRange[0], aboveCenter - 5),
                Math.min(aboveRange[1], aboveCenter + 5),
              ]
            : [];
          const belowCandidates = belowFits
            ? [
                belowCenter,
                Math.max(belowRange[0], belowCenter - 5),
                Math.min(belowRange[1], belowCenter + 5),
              ]
            : [];
          offsets =
            gapAbove >= gapBelow
              ? [...aboveCandidates, ...belowCandidates]
              : [...belowCandidates, ...aboveCandidates];
        }
        const label = compact(point.value),
          textWidth = Math.max(48, label.length * 7.6);
        for (const offset of offsets) {
          const candidate = Math.max(
            minLabelY,
            Math.min(maxLabelY, point.y + offset),
          );
          const box: LabelBox = {
            left: point.x - textWidth / 2 - 5,
            right: point.x + textWidth / 2 + 5,
            top: candidate - 15,
            bottom: candidate + 5,
          };
          const collision = placed.some(
            (other) =>
              box.left < other.right &&
              box.right > other.left &&
              box.top < other.bottom + 5 &&
              box.bottom + 5 > other.top,
          );
          if (collision) continue;
          placed.push(box);
          labelPositions.set(`${key}-${index}`, candidate);
          break;
        }
      });
    });
  } else
    rows.forEach((_, index) => {
      const minLabelY = top + 12,
        maxLabelY = height - bottom - 5,
        gap = 21;
      const labels = plotted
        .map(({ key, points }) => ({
          key,
          labelY:
            points[index].y +
            (denseAnnualView ? (index % 2 === 0 ? -18 : 28) : -14),
        }))
        .sort((a, b) => a.labelY - b.labelY);
      labels.forEach((label, labelIndex) => {
        const previous = labelIndex
          ? labels[labelIndex - 1].labelY
          : minLabelY - gap;
        label.labelY = Math.max(minLabelY, label.labelY, previous + gap);
      });
      const overflow = (labels.at(-1)?.labelY ?? maxLabelY) - maxLabelY;
      if (overflow > 0)
        labels.forEach((label) => {
          label.labelY -= overflow;
        });
      for (let labelIndex = labels.length - 2; labelIndex >= 0; labelIndex -= 1)
        labels[labelIndex].labelY = Math.min(
          labels[labelIndex].labelY,
          labels[labelIndex + 1].labelY - gap,
        );
      const underflow = minLabelY - (labels[0]?.labelY ?? minLabelY);
      if (underflow > 0)
        labels.forEach((label) => {
          label.labelY += underflow;
        });
      labels.forEach((label) =>
        labelPositions.set(`${label.key}-${index}`, label.labelY),
      );
    });
  if (!series.length)
    return (
      <div className="empty-chart">
        Selecione ao menos uma combinação de filtros.
      </div>
    );
  return (
    <svg
      className={denseAnnualView ? "dense-line-chart" : undefined}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={
        groupTotal
          ? "Faturamento mensal total do grupo"
          : operation
            ? "Faturamento mensal por operação"
            : "Faturamento mensal por empresa"
      }
    >
      {[0, 0.25, 0.5, 0.75, 1].map((part) => (
        <g key={part}>
          <line
            x1={left}
            x2={width - right}
            y1={y(ceiling * part)}
            y2={y(ceiling * part)}
            className="grid-line"
          />
          <text
            className="axis-label"
            x={left - 8}
            y={y(ceiling * part) + 4}
            textAnchor="end"
          >
            {axisNumber.format((ceiling * part) / 1000)} mil
          </text>
        </g>
      ))}
      {rows.map((row, index) => (
        <text
          className="month-label"
          key={row.periodKey}
          x={x(index)}
          y={height - 9}
          textAnchor="middle"
        >
          {row.label}
        </text>
      ))}
      {plotted.map(({ key, points }) => (
        <g key={key}>
          <polyline
            points={points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={seriesColor[key]}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {points.map((p, index) => {
            const positionKey = `${key}-${index}`,
              labelY = labelPositions.get(positionKey),
              textAnchor = companyView
                ? "middle"
                : index === 0
                  ? "start"
                  : index === points.length - 1
                    ? "end"
                    : "middle",
              period = rows[index];
            return (
              <g
                key={index}
                className={onPointSelect ? "interactive-point" : undefined}
                role={onPointSelect ? "button" : undefined}
                tabIndex={onPointSelect ? 0 : undefined}
                aria-label={
                  onPointSelect
                    ? `${key}, ${period.label}: ${money.format(p.value)}. Abrir composição.`
                    : undefined
                }
                onClick={() => onPointSelect?.(key, period)}
                onKeyDown={(event) => {
                  if (
                    onPointSelect &&
                    (event.key === "Enter" || event.key === " ")
                  ) {
                    event.preventDefault();
                    onPointSelect(key, period);
                  }
                }}
              >
                <circle className="point-hit" cx={p.x} cy={p.y} r="14" />
                <circle cx={p.x} cy={p.y} r="5" fill={seriesColor[key]}>
                  <title>
                    {key}: {money.format(p.value)} — clique para ver a
                    composição
                  </title>
                </circle>
                {labelY !== undefined && (
                  <>
                    <line
                      className={
                        companyView ? "company-label-guide" : "label-guide"
                      }
                      x1={p.x}
                      y1={p.y - 6}
                      x2={p.x}
                      y2={labelY < p.y ? labelY + 5 : labelY - 12}
                      stroke={seriesColor[key]}
                    />
                    <text
                      className="value-label"
                      style={{ fill: seriesColor[key] }}
                      x={p.x}
                      y={labelY}
                      textAnchor={textAnchor}
                    >
                      {compact(p.value)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function Ranked({
  rows,
  onSelect,
}: {
  rows: readonly (readonly [string, number])[];
  onSelect?: (label: string) => void;
}) {
  if (!rows.length)
    return <p className="empty-copy">Nenhum resultado para a seleção atual.</p>;
  const max = Math.max(1, ...rows.map((row) => row[1]));
  return (
    <div className="ranked">
      {rows.map(([label, value]) => (
        <button
          type="button"
          key={label}
          onClick={() => onSelect?.(label)}
          title={`${label}: ${money.format(value)} — clique para ver a composição`}
        >
          <strong>{label}</strong>
          <i>
            <b style={{ width: `${(value / max) * 100}%` }} />
          </i>
          <span>{compact(value)}</span>
        </button>
      ))}
    </div>
  );
}

function aggregateRank(
  rows: FilterCubeRow[],
  key: "client" | "municipality" | "state",
) {
  const totals = new Map<string, number>();
  rows.forEach((row) =>
    totals.set(row[key], (totals.get(row[key]) ?? 0) + row.gross),
  );
  return Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
}

export default function Dashboard() {
  const [demoState, setDemoState] = useState(readDemoState);
  const dataRows = useMemo(() => baseFor(demoState), [demoState]);
  const {
    clients: dataClientNames,
    periods: periodOptions,
    lastDate,
  } = useMemo(() => summarizeDemoRows(dataRows), [dataRows]);
  const initialPeriod = periodOptions.at(-1);
  const initialMonth = initialPeriod?.months.at(-1) ?? "11";
  const updatedAtLabel = lastDate.split("-").reverse().join("/");
  const [dialog, setDialog] = useState<DialogMode | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [openFilter, setOpenFilter] = useState<FilterPopoverName>(null);
  const [selectedCompanies, setSelectedCompanies] =
    useState<Company[]>(allCompanies);
  const [selectedOperations, setSelectedOperations] =
    useState<Operation[]>(allOperations);
  const [selectedBillingTypes, setSelectedBillingTypes] =
    useState<BillingType[]>(allBillingTypes);
  const [selectedReceiptTypes, setSelectedReceiptTypes] =
    useState<ReceiptType[]>(allReceiptTypes);
  const [selectedClientTypes, setSelectedClientTypes] =
    useState<ClientType[]>(allClientTypes);
  // null = todos os clientes; [] = nenhum cliente; lista = seleção explícita.
  const [selectedClients, setSelectedClients] = useState<string[] | null>(null);
  const [startDay, setStartDay] = useState(1);
  const [endDay, setEndDay] = useState(() =>
    new Date(initialPeriod?.year ?? 2025, Number(initialMonth), 0).getDate(),
  );
  const [clientQuery, setClientQuery] = useState("");
  const [selectedMonths, setSelectedMonths] = useState<string[]>([
    initialMonth,
  ]);
  const [selectedYears, setSelectedYears] = useState<number[]>([
    initialPeriod?.year ?? 2025,
  ]);
  useEffect(() => {
    if (!openFilter) return;
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest("[data-filter-popover]")
      )
        setOpenFilter(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenFilter(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openFilter]);
  const availableYears = useMemo(
    () => periodOptions.map((period) => period.year),
    [periodOptions],
  );
  const availableMonths = useMemo(
    () =>
      Array.from(
        new Set(
          periodOptions
            .filter((period) => selectedYears.includes(period.year))
            .flatMap((period) => period.months),
        ),
      ).sort(),
    [periodOptions, selectedYears],
  );
  const daysInSelection = useMemo(
    () =>
      Math.max(
        ...periodOptions
          .filter((period) => selectedYears.includes(period.year))
          .flatMap((period) =>
            period.months.map((month) =>
              new Date(period.year, Number(month), 0).getDate(),
            ),
          ),
        1,
      ),
    [periodOptions, selectedYears],
  );
  const companies = useMemo(
    () =>
      selectedCompanies.filter((company) =>
        selectedOperations.includes(operationFor(company)),
      ),
    [selectedCompanies, selectedOperations],
  );
  const filteredCube = useMemo(
    () =>
      dataRows.filter(
        (row) =>
          companies.includes(row.company) &&
          selectedBillingTypes.includes(row.billing) &&
          selectedReceiptTypes.includes(row.receipt) &&
          selectedClientTypes.includes(row.clientType) &&
          (selectedClients === null || selectedClients.includes(row.client)),
      ),
    [
      companies,
      dataRows,
      selectedBillingTypes,
      selectedClients,
      selectedClientTypes,
      selectedReceiptTypes,
    ],
  );
  const periodFilteredCube = useMemo(
    () =>
      filteredCube.filter(
        (row) =>
          selectedYears.includes(row.year) &&
          selectedMonths.includes(row.month),
      ),
    [filteredCube, selectedMonths, selectedYears],
  );
  const lineYearFilteredCube = useMemo(
    () => filteredCube.filter((row) => selectedYears.includes(row.year)),
    [filteredCube, selectedYears],
  );
  const displayCompanies = useMemo(
    () =>
      companies.filter((company) =>
        periodFilteredCube.some((row) => row.company === company),
      ),
    [companies, periodFilteredCube],
  );
  const lineDisplayCompanies = useMemo(
    () =>
      companies.filter((company) =>
        lineYearFilteredCube.some((row) => row.company === company),
      ),
    [companies, lineYearFilteredCube],
  );
  const lineActiveOperations = useMemo(
    () =>
      selectedOperations.filter((operation) =>
        lineDisplayCompanies.some(
          (company) => operationFor(company) === operation,
        ),
      ),
    [lineDisplayCompanies, selectedOperations],
  );
  const lineCurrentRows = useMemo(
    () =>
      lineYearFilteredCube.filter(
        (row) => row.day >= startDay && row.day <= endDay,
      ),
    [endDay, lineYearFilteredCube, startDay],
  );
  const monthlyRows = useMemo<MonthlyRow[]>(
    () =>
      availableMonths.map((month) => {
        const values = { ALFA: 0, BETA: 0, GAMA: 0 } as Record<Company, number>;
        lineCurrentRows.forEach((row) => {
          if (row.month === month) values[row.company] += row.gross;
        });
        return {
          periodKey: `${selectedYears.join("+")}-${month}`,
          year: selectedYears[0] ?? 2025,
          month,
          label: monthLabels[month],
          ...values,
        };
      }),
    [availableMonths, lineCurrentRows, selectedYears],
  );
  const selectedPeriodMaxDataDay = useMemo(
    () => Math.max(...periodFilteredCube.map((row) => row.day), 1),
    [periodFilteredCube],
  );
  const dailyRows = useMemo(
    () =>
      Array.from({ length: selectedPeriodMaxDataDay }, (_, index) => {
        const day = index + 1,
          values = { ALFA: 0, BETA: 0, GAMA: 0 } as Record<Company, number>;
        periodFilteredCube.forEach((row) => {
          if (row.day === day) values[row.company] += row.gross;
        });
        return { day, ...values };
      }),
    [periodFilteredCube, selectedPeriodMaxDataDay],
  );
  const visibleDaily = useMemo(
    () => dailyRows.filter((row) => row.day >= startDay && row.day <= endDay),
    [dailyRows, startDay, endDay],
  );
  const grossByCompany = useMemo(
    () =>
      Object.fromEntries(
        allCompanies.map((company) => [
          company,
          visibleDaily.reduce((sum, row) => sum + row[company], 0),
        ]),
      ) as Record<Company, number>,
    [visibleDaily],
  );
  const gross = companies.reduce(
    (sum, company) => sum + grossByCompany[company],
    0,
  );
  const north = grossByCompany.ALFA + grossByCompany.BETA;
  const south = grossByCompany.GAMA;
  const dayDenominator = Math.max(daysInSelection - 1, 1);
  const railStyle = {
    "--start": `${((startDay - 1) / dayDenominator) * 100}%`,
    "--end": `${((endDay - 1) / dayDenominator) * 100}%`,
  } as CSSProperties;
  const setStart = (value: number) =>
    setStartDay(Math.max(1, Math.min(value || 1, endDay, daysInSelection)));
  const setEnd = (value: number) =>
    setEndDay(
      Math.min(
        daysInSelection,
        Math.max(value || daysInSelection, startDay, 1),
      ),
    );
  const applyMonthSelection = (months: string[]) => {
    const next = months.length ? [...months].sort() : selectedMonths;
    setSelectedMonths(next);
  };
  const setMonthSelection = (month: string) => {
    const next = toggleItem(selectedMonths, month);
    if (next.length) applyMonthSelection(next);
  };
  const setYearSelection = (year: number) => {
    const next = selectedYears.includes(year)
      ? selectedYears.filter((item) => item !== year)
      : [...selectedYears, year].sort();
    if (!next.length) return;
    const periods = periodOptions.filter((period) =>
      next.includes(period.year),
    );
    const months = Array.from(
      new Set(periods.flatMap((period) => period.months)),
    ).sort();
    const validMonths = selectedMonths.filter((month) =>
      months.includes(month),
    );
    const nextMonths = validMonths.length
      ? validMonths
      : [months.at(-1) ?? "11"];
    const maxDays = Math.max(
      ...periods.flatMap((period) =>
        period.months.map((month) =>
          new Date(period.year, Number(month), 0).getDate(),
        ),
      ),
      1,
    );
    setSelectedYears(next);
    setSelectedMonths(nextMonths);
    setStartDay(1);
    setEndDay(maxDays);
  };
  const selectAllYears = () => {
    const next =
      selectedYears.length === availableYears.length
        ? [availableYears.at(-1) ?? 2025]
        : availableYears;
    const periods = periodOptions.filter((period) =>
      next.includes(period.year),
    );
    const months = Array.from(
      new Set(periods.flatMap((period) => period.months)),
    ).sort();
    const validMonths = selectedMonths.filter((month) =>
      months.includes(month),
    );
    const nextMonths = validMonths.length
      ? validMonths
      : [months.at(-1) ?? "11"];
    setSelectedYears(next);
    setSelectedMonths(nextMonths);
    setStartDay(1);
    setEndDay(
      Math.max(
        ...periods.flatMap((period) =>
          period.months.map((month) =>
            new Date(period.year, Number(month), 0).getDate(),
          ),
        ),
        1,
      ),
    );
  };
  const eligibleClientNames = useMemo(
    () =>
      new Set(
        dataRows
          .filter((row) => selectedClientTypes.includes(row.clientType))
          .map((row) => row.client),
      ),
    [dataRows, selectedClientTypes],
  );
  const visibleClientOptions = useMemo(
    () =>
      dataClientNames.filter(
        (name) =>
          eligibleClientNames.has(name) &&
          name
            .toLocaleLowerCase("pt-BR")
            .includes(clientQuery.toLocaleLowerCase("pt-BR")),
      ),
    [clientQuery, dataClientNames, eligibleClientNames],
  );
  const toggleClient = (client: string) =>
    setSelectedClients((current) => {
      // null representa a base completa. A lista vazia representa nenhum cliente.
      // Partindo da base completa, clicar em um cliente exclui somente esse cliente;
      // nos demais estados, o clique alterna sua inclusão na seleção explícita.
      if (current === null)
        return dataClientNames.filter(
          (name) => eligibleClientNames.has(name) && name !== client,
        );
      return toggleItem(current, client);
    });
  const maxDaily = Math.max(
    ...visibleDaily.map((row) =>
      displayCompanies.reduce((sum, company) => sum + row[company], 0),
    ),
    1,
  );
  const selectionLabel = displayCompanies.length
    ? displayCompanies.join(" + ")
    : "Nenhuma combinação ativa";
  const billingSelectionLabel =
    selectedBillingTypes
      .map((type) => (type === "CONTRATO" ? "Contrato" : "Eventual"))
      .join(" + ") || "Nenhum tipo de faturamento";
  const receiptSelectionLabel =
    selectedReceiptTypes
      .map((type) => (type === "BOLETO" ? "Boleto Bancário" : "Carteira"))
      .join(" + ") || "Nenhum tipo de recebimento";
  const clientTypeSelectionLabel =
    selectedClientTypes.join(" + ") || "Nenhum tipo de cliente";
  const clientSelectionLabel =
    selectedClients === null
      ? "Todos os clientes"
      : selectedClients.length === 0
        ? "Nenhum cliente selecionado"
        : selectedClients.length === 1
          ? selectedClients[0]
          : `${selectedClients.length} clientes selecionados`;
  const monthSelectionLabel =
    selectedMonths.length === availableMonths.length
      ? "Todos os meses"
      : selectedMonths.length === 1
        ? monthLabels[selectedMonths[0]]
        : `${selectedMonths.length} meses`;
  const yearSelectionLabel =
    selectedYears.length === availableYears.length
      ? "Todos os anos"
      : selectedYears.length === 1
        ? String(selectedYears[0])
        : `${selectedYears.length} anos`;
  const periodSelectionLabel = `${monthSelectionLabel} • ${yearSelectionLabel}`;
  const currentPeriodRows = useMemo(
    () =>
      periodFilteredCube.filter(
        (row) => row.day >= startDay && row.day <= endDay,
      ),
    [endDay, periodFilteredCube, startDay],
  );
  const importedNotes = new Set(
    currentPeriodRows.map((row) => [row.company, row.invoiceNumber].join("|")),
  ).size;
  const importedClients = new Set(currentPeriodRows.map((row) => row.client))
    .size;
  const fiscalNet = currentPeriodRows.reduce(
    (sum, row) => sum + (row.net ?? 0),
    0,
  );
  const fiscalTaxes = currentPeriodRows.reduce(
    (sum, row) => sum + (row.taxes ?? 0),
    0,
  );
  const fiscalWithholdings = currentPeriodRows.reduce(
    (sum, row) => sum + (row.withholdings ?? 0),
    0,
  );
  const billingRows = displayCompanies.map((company) => ({
    company,
    contract: currentPeriodRows.reduce(
      (sum, row) =>
        sum +
        (row.company === company && row.billing === "CONTRATO" ? row.gross : 0),
      0,
    ),
    eventual: currentPeriodRows.reduce(
      (sum, row) =>
        sum +
        (row.company === company && row.billing === "EVENTUAL" ? row.gross : 0),
      0,
    ),
  }));
  const clientRanking = useMemo(
    () => aggregateRank(currentPeriodRows, "client"),
    [currentPeriodRows],
  );
  const municipalityRanking = useMemo(
    () => aggregateRank(currentPeriodRows, "municipality"),
    [currentPeriodRows],
  );
  const stateRanking = useMemo(
    () => aggregateRank(currentPeriodRows, "state"),
    [currentPeriodRows],
  );
  const resetSelections = () => {
    setSelectedCompanies(allCompanies);
    setSelectedOperations(allOperations);
    setSelectedBillingTypes(allBillingTypes);
    setSelectedReceiptTypes(allReceiptTypes);
    setSelectedClientTypes(allClientTypes);
    setSelectedClients(null);
    setClientQuery("");
  };
  const resetFilters = () => {
    const period = periodOptions.at(-1);
    const month = period?.months.at(-1) ?? "11";
    resetSelections();
    setSelectedYears([period?.year ?? 2025]);
    setSelectedMonths([month]);
    setStartDay(1);
    setEndDay(new Date(period?.year ?? 2025, Number(month), 0).getDate());
  };
  function openDetails(label: string, rows: FilterCubeRow[]) {
    setDetail({ label, rows });
    setDialog("Notas e linhas");
  }

  function openPointDetails(
    series: Company | Operation | "GRUPO",
    period: MonthlyRow,
  ) {
    const rows = lineCurrentRows.filter(
      (row) =>
        row.month === period.month &&
        (series === "GRUPO" ||
          series === row.company ||
          series === operationFor(row.company)),
    );
    openDetails(series + " • " + period.label, rows);
  }

  function selectShortcut(label: (typeof shortcuts)[number]["label"]) {
    setOpenFilter(null);
    setDetail(null);
    if (label === "Visão geral") {
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    setDialog(label);
  }

  function selectLatest(rows: FilterCubeRow[]) {
    const period = summarizeDemoRows(rows).periods.at(-1);
    if (!period) return;
    const month = period.months.at(-1) ?? "11";
    resetSelections();
    setSelectedYears([period.year]);
    setSelectedMonths([month]);
    setStartDay(1);
    setEndDay(new Date(period.year, Number(month), 0).getDate());
  }

  function applyUpdate(
    rows: FilterCubeRow[],
    comparisons: SnapshotComparison[],
  ) {
    const next = applyDemoRows(demoState, rows, comparisons);
    setDemoState(next);
    selectLatest(baseFor(next));
  }

  function restoreBase() {
    saveDemoState(initialState);
    setDemoState(initialState);
    selectLatest(baseFor(initialState));
  }

  return (
    <div className="shell">
      <aside className="rail" aria-label="Atalhos do Dashboard">
        <div className="rail-logo">
          <div className="rail-mark" aria-hidden="true">
            <DemoMark />
          </div>
          <span>DEMONSTRAÇÃO</span>
        </div>
        {shortcuts.map((shortcut) => (
          <button
            type="button"
            key={shortcut.label}
            className={
              (dialog ?? "Visão geral") === shortcut.label ? "active" : ""
            }
            aria-label={shortcut.label}
            onClick={() => selectShortcut(shortcut.label)}
          >
            <b aria-hidden="true">{shortcut.icon}</b>
            <span>{shortcut.label}</span>
          </button>
        ))}
      </aside>
      <main className="dashboard" id="dashboard-top">
        <section className="filter-grid">
          <div className="brand-tile">
            <div className="brand-lockup">
              <DemoMark />
              <div>
                <strong>DEMO</strong>
                <small>PAINEL ANALÍTICO</small>
              </div>
            </div>
            <div className="brand-copy">
              <strong>
                Indicadores de
                <br />
                Faturamento
              </strong>
            </div>
          </div>
          <div className="filter-card">
            <h2>Empresa</h2>
            <button
              type="button"
              role="checkbox"
              aria-checked={selectedCompanies.length === allCompanies.length}
              className={
                selectedCompanies.length === allCompanies.length
                  ? "selected"
                  : ""
              }
              onClick={() =>
                setSelectedCompanies((current) =>
                  current.length === allCompanies.length ? [] : allCompanies,
                )
              }
            >
              <i />
              Selecionar tudo
            </button>
            {allCompanies.map((item) => (
              <button
                type="button"
                role="checkbox"
                aria-checked={selectedCompanies.includes(item)}
                key={item}
                className={selectedCompanies.includes(item) ? "selected" : ""}
                onClick={() =>
                  setSelectedCompanies((current) => toggleItem(current, item))
                }
              >
                <i />
                {item}
              </button>
            ))}
          </div>
          <div className="filter-card">
            <h2>Tipo faturamento</h2>
            <button
              type="button"
              role="checkbox"
              aria-checked={
                selectedBillingTypes.length === allBillingTypes.length
              }
              className={
                selectedBillingTypes.length === allBillingTypes.length
                  ? "selected"
                  : ""
              }
              onClick={() =>
                setSelectedBillingTypes((current) =>
                  current.length === allBillingTypes.length
                    ? []
                    : allBillingTypes,
                )
              }
            >
              <i />
              Selecionar tudo
            </button>
            {allBillingTypes.map((item) => (
              <button
                type="button"
                role="checkbox"
                aria-checked={selectedBillingTypes.includes(item)}
                key={item}
                className={
                  selectedBillingTypes.includes(item) ? "selected" : ""
                }
                onClick={() =>
                  setSelectedBillingTypes((current) =>
                    toggleItem(current, item),
                  )
                }
              >
                <i />
                {item === "CONTRATO" ? "Contrato" : "Eventual"}
              </button>
            ))}
          </div>
          <div className="filter-card">
            <h2>Tipo recebimento</h2>
            <button
              type="button"
              role="checkbox"
              aria-checked={
                selectedReceiptTypes.length === allReceiptTypes.length
              }
              className={
                selectedReceiptTypes.length === allReceiptTypes.length
                  ? "selected"
                  : ""
              }
              onClick={() =>
                setSelectedReceiptTypes((current) =>
                  current.length === allReceiptTypes.length
                    ? []
                    : allReceiptTypes,
                )
              }
            >
              <i />
              Selecionar tudo
            </button>
            {allReceiptTypes.map((item) => (
              <button
                type="button"
                role="checkbox"
                aria-checked={selectedReceiptTypes.includes(item)}
                key={item}
                className={
                  selectedReceiptTypes.includes(item) ? "selected" : ""
                }
                onClick={() =>
                  setSelectedReceiptTypes((current) =>
                    toggleItem(current, item),
                  )
                }
              >
                <i />
                {item === "BOLETO" ? "Boleto Bancário" : "Carteira"}
              </button>
            ))}
          </div>
          <div className="search-card client-card">
            <span>Busca cliente</span>
            <div className="search-input">
              ⌕
              <input
                aria-label="Pesquisar cliente"
                aria-controls="client-filter-options"
                value={clientQuery}
                onChange={(event) => setClientQuery(event.target.value)}
                placeholder="Pesquisar"
              />
            </div>
            <div
              className="client-options"
              id="client-filter-options"
              role="group"
              aria-label="Lista de clientes"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={selectedClients === null}
                className={selectedClients === null ? "selected" : ""}
                onClick={() =>
                  setSelectedClients((current) =>
                    current === null ? [] : null,
                  )
                }
              >
                <i />
                Selecionar tudo
              </button>
              {visibleClientOptions.map((client) => (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={
                    selectedClients === null || selectedClients.includes(client)
                  }
                  className={
                    selectedClients === null || selectedClients.includes(client)
                      ? "selected"
                      : ""
                  }
                  title={client}
                  key={client}
                  onClick={() => toggleClient(client)}
                >
                  <i />
                  <span>{client}</span>
                </button>
              ))}
              {!visibleClientOptions.length && (
                <p>Nenhum cliente encontrado.</p>
              )}
            </div>
          </div>
        </section>
        <section className="hero-grid">
          <button
            className={
              selectedOperations.length === allOperations.length &&
              selectedCompanies.length === allCompanies.length
                ? "hero active"
                : "hero"
            }
            onClick={() => {
              setSelectedOperations(allOperations);
              setSelectedCompanies(allCompanies);
            }}
          >
            <span>Subtotal</span>
            <strong>{money.format(north + south)}</strong>
            <small>NORTE + SUL</small>
          </button>
          <button
            className={
              selectedOperations.includes("NORTE")
                ? "hero pb active"
                : "hero pb"
            }
            onClick={() =>
              setSelectedOperations((current) => toggleItem(current, "NORTE"))
            }
          >
            <span>NORTE</span>
            <strong>{money.format(north)}</strong>
            <small>ALFA + BETA</small>
          </button>
          <button
            className={
              selectedOperations.includes("SUL") ? "hero pe active" : "hero pe"
            }
            onClick={() =>
              setSelectedOperations((current) => toggleItem(current, "SUL"))
            }
          >
            <span>SUL</span>
            <strong>{money.format(south)}</strong>
            <small>GAMA</small>
          </button>
          <article className="date-card">
            <span>Dados atualizados até:</span>
            <strong>{updatedAtLabel}</strong>
            <label>DIA</label>
            <div className="day-inputs">
              <input
                aria-label="Dia inicial"
                type="number"
                min="1"
                max={endDay}
                value={startDay}
                onChange={(event) => setStart(Number(event.target.value))}
              />
              <input
                aria-label="Dia final"
                type="number"
                min={startDay}
                max={daysInSelection}
                value={endDay}
                onChange={(event) => setEnd(Number(event.target.value))}
              />
            </div>
            <div className="dual-range" style={railStyle}>
              <div />
              <input
                aria-label="Deslizar dia inicial"
                type="range"
                min="1"
                max={daysInSelection}
                value={startDay}
                onChange={(event) => setStart(Number(event.target.value))}
              />
              <input
                aria-label="Deslizar dia final"
                type="range"
                min="1"
                max={daysInSelection}
                value={endDay}
                onChange={(event) => setEnd(Number(event.target.value))}
              />
            </div>
          </article>
          <div
            className="period multi-period"
            id="period-controls"
            data-filter-popover
          >
            <span>Mês</span>
            <details open={openFilter === "months"}>
              <summary
                aria-expanded={openFilter === "months"}
                onClick={(event) => {
                  event.preventDefault();
                  setOpenFilter((current) =>
                    current === "months" ? null : "months",
                  );
                }}
              >
                {monthSelectionLabel}
              </summary>
              <div className="period-options">
                <button
                  type="button"
                  className={
                    selectedMonths.length === availableMonths.length
                      ? "selected"
                      : ""
                  }
                  onClick={() =>
                    applyMonthSelection(
                      selectedMonths.length === availableMonths.length
                        ? [availableMonths.at(-1) ?? "11"]
                        : availableMonths,
                    )
                  }
                >
                  <i />
                  Selecionar tudo
                </button>
                {availableMonths.map((month) => (
                  <button
                    type="button"
                    className={selectedMonths.includes(month) ? "selected" : ""}
                    key={month}
                    onClick={() => setMonthSelection(month)}
                  >
                    <i />
                    {monthLabels[month].replace("_", " • ")}
                  </button>
                ))}
              </div>
            </details>
            <small>
              {selectedMonths.length} de {availableMonths.length} meses
              selecionados
            </small>
          </div>
          <div className="period multi-period" data-filter-popover>
            <span>Ano</span>
            <details open={openFilter === "years"}>
              <summary
                aria-expanded={openFilter === "years"}
                onClick={(event) => {
                  event.preventDefault();
                  setOpenFilter((current) =>
                    current === "years" ? null : "years",
                  );
                }}
              >
                {yearSelectionLabel}
              </summary>
              <div className="period-options">
                <button
                  type="button"
                  className={
                    selectedYears.length === availableYears.length
                      ? "selected"
                      : ""
                  }
                  onClick={selectAllYears}
                >
                  <i />
                  Selecionar tudo
                </button>
                {[...availableYears].reverse().map((year) => (
                  <button
                    type="button"
                    className={selectedYears.includes(year) ? "selected" : ""}
                    key={year}
                    onClick={() => setYearSelection(year)}
                  >
                    <i />
                    {year}
                  </button>
                ))}
              </div>
            </details>
            <small>
              Histórico {periodOptions[0]?.year}–{periodOptions.at(-1)?.year}
            </small>
          </div>
          <div className="period client-type-period">
            <span>Tipo cliente</span>
            <button
              type="button"
              role="checkbox"
              aria-checked={
                selectedClientTypes.length === allClientTypes.length
              }
              className={
                selectedClientTypes.length === allClientTypes.length
                  ? "selected"
                  : ""
              }
              onClick={() =>
                setSelectedClientTypes((current) =>
                  current.length === allClientTypes.length
                    ? []
                    : allClientTypes,
                )
              }
            >
              <i />
              Selecionar tudo
            </button>
            {allClientTypes.map((item) => (
              <button
                type="button"
                role="checkbox"
                aria-checked={selectedClientTypes.includes(item)}
                className={selectedClientTypes.includes(item) ? "selected" : ""}
                key={item}
                onClick={() =>
                  setSelectedClientTypes((current) => toggleItem(current, item))
                }
              >
                <i />
                {item}
              </button>
            ))}
          </div>
        </section>
        <div className="scope-line">
          <i />
          Mostrando <strong>{selectionLabel}</strong>
          <span>•</span>
          {billingSelectionLabel}
          <span>•</span>
          {receiptSelectionLabel}
          <span>•</span>
          {clientTypeSelectionLabel}
          <span>•</span>
          <strong>{clientSelectionLabel}</strong>
          <span>•</span>
          <strong>{periodSelectionLabel}</strong>
          <span>•</span>Dias: {String(startDay).padStart(2, "0")} a{" "}
          {String(endDay).padStart(2, "0")}
          <span>•</span>dados até {updatedAtLabel}
          <span>•</span>
          <strong>
            Fonte:{" "}
            {demoState.history[0]?.file ?? "Base fictícia de demonstração"}
          </strong>
          <button onClick={resetFilters}>Limpar filtros</button>
        </div>
        <section className="micro-kpis" aria-label="Indicadores financeiros">
          <KpiCard
            label="Faturamento bruto"
            value={money.format(gross)}
            description="Valor total faturado no período selecionado, antes das deduções."
          />
          <KpiCard
            label="Faturamento líquido"
            value={money.format(fiscalNet)}
            detail={"Origem: Valor líquido faturamento"}
            description="Soma da coluna Valor líquido faturamento dos relatórios NORTE e SUL no período selecionado."
          />
          <KpiCard
            label="Impostos"
            value={money.format(fiscalTaxes)}
            detail={"Origem: Valor ISS"}
            description="Soma da coluna Valor ISS dos relatórios NORTE e SUL no período selecionado."
          />
          <KpiCard
            label="Retenções"
            value={money.format(fiscalWithholdings)}
            detail={"ISS • PIS • COFINS • CSLL • IR • INSS retidos"}
            description="Soma das colunas de ISS, PIS, COFINS, CSLL, IR e INSS retidos nos relatórios NORTE e SUL."
          />
          <KpiCard
            label="Notas fiscais"
            value={importedNotes}
            description="Quantidade de notas fiscais consideradas no período."
          />
          <KpiCard
            label="Clientes faturados"
            value={importedClients}
            description="Quantidade de clientes com faturamento registrado no período."
          />
          <KpiCard
            label="Ticket médio"
            value={importedNotes ? money.format(gross / importedNotes) : "—"}
            description="Valor médio por nota fiscal: faturamento bruto dividido pela quantidade de notas."
          />
        </section>
        <p className="range-note imported">
          Ambiente de demonstração • Dados inteiramente fictícios para fins de
          portfólio.
        </p>
        <section className="main-charts">
          <article className="panel">
            <header>
              <h2>Faturamento por empresa</h2>
              <Legend companies={lineDisplayCompanies} />
            </header>
            <LineChart
              companies={lineDisplayCompanies}
              rows={monthlyRows}
              onPointSelect={openPointDetails}
            />
          </article>
          <article className="panel">
            <header>
              <h2>Faturamento por operação</h2>
              <div className="legend">
                {lineActiveOperations.map((operation) => (
                  <span key={operation}>
                    <i
                      style={{
                        background:
                          operation === "NORTE" ? "#12ef66" : "#3277ff",
                      }}
                    />
                    Faturamento {operation}
                  </span>
                ))}
              </div>
            </header>
            <LineChart
              companies={lineDisplayCompanies}
              operations={lineActiveOperations}
              rows={monthlyRows}
              onPointSelect={openPointDetails}
            />
          </article>
          <article className="panel">
            <header>
              <h2>Faturamento por dia</h2>
              <Legend companies={displayCompanies} />
            </header>
            {displayCompanies.length ? (
              <div
                className="daily-chart"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(visibleDaily.length, 1)},minmax(10px,1fr))`,
                }}
              >
                {visibleDaily.map((row) => {
                  const total = displayCompanies.reduce(
                    (sum, company) => sum + row[company],
                    0,
                  );
                  return (
                    <button
                      type="button"
                      className="day"
                      key={row.day}
                      aria-label={`Dia ${row.day}: ${money.format(total)}. Abrir notas do dia.`}
                      onClick={() =>
                        openDetails(
                          "Dia " + row.day + " • " + periodSelectionLabel,
                          currentPeriodRows.filter(
                            (item) => item.day === row.day,
                          ),
                        )
                      }
                    >
                      <strong className="day-total" title={money.format(total)}>
                        {dailyTotalLabel(total)}
                      </strong>
                      <div
                        className="stack"
                        aria-hidden="true"
                        style={{
                          height: `${Math.max(2, (total / maxDaily) * 78)}%`,
                        }}
                      >
                        {displayCompanies.map((company) => (
                          <i
                            key={company}
                            style={{
                              height: `${total ? (row[company] / total) * 100 : 0}%`,
                              background: colors[company],
                            }}
                          />
                        ))}
                      </div>
                      <small>{row.day}</small>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="empty-chart">
                Selecione ao menos uma combinação de filtros.
              </div>
            )}
          </article>
          <article className="panel">
            <header>
              <h2>Faturamento total do grupo</h2>
              <div className="legend">
                <span>
                  <i style={{ background: "#dfff20" }} />
                  ALFA + BETA + GAMA
                </span>
              </div>
            </header>
            <LineChart
              companies={lineDisplayCompanies}
              rows={monthlyRows}
              onPointSelect={openPointDetails}
              groupTotal
            />
          </article>
        </section>
        <section className="bottom-charts" id="notes-section">
          <article className="panel compact-billing-panel">
            <header>
              <h2>Tipo de faturamento</h2>
              <div className="legend">
                {selectedBillingTypes.includes("CONTRATO") && (
                  <span>
                    <i style={{ background: "#3f873b" }} />
                    Contrato
                  </span>
                )}
                {selectedBillingTypes.includes("EVENTUAL") && (
                  <span>
                    <i style={{ background: "#4ab6ed" }} />
                    Eventual
                  </span>
                )}
              </div>
            </header>
            {displayCompanies.length &&
            selectedBillingTypes.length &&
            selectedReceiptTypes.length ? (
              <div className="horizontal">
                {billingRows.map((row) => {
                  const total = row.contract + row.eventual || 1;
                  return (
                    <div key={row.company}>
                      <strong>{row.company}</strong>
                      <span>
                        <button
                          type="button"
                          className="contract-segment"
                          disabled={!row.contract}
                          onClick={() =>
                            openDetails(
                              row.company + " • Contrato",
                              currentPeriodRows.filter(
                                (item) =>
                                  item.company === row.company &&
                                  item.billing === "CONTRATO",
                              ),
                            )
                          }
                          style={{ width: `${(row.contract / total) * 100}%` }}
                          title={`Contrato ${row.company}: ${money.format(row.contract)} — clique para ver a composição`}
                        >
                          {row.contract ? compact(row.contract) : ""}
                        </button>
                        <button
                          type="button"
                          className="eventual-segment"
                          disabled={!row.eventual}
                          onClick={() =>
                            openDetails(
                              row.company + " • Eventual",
                              currentPeriodRows.filter(
                                (item) =>
                                  item.company === row.company &&
                                  item.billing === "EVENTUAL",
                              ),
                            )
                          }
                          style={{ width: `${(row.eventual / total) * 100}%` }}
                          title={`Eventual ${row.company}: ${money.format(row.eventual)} — clique para ver a composição`}
                        >
                          {row.eventual ? compact(row.eventual) : ""}
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-chart">
                Selecione ao menos uma combinação de filtros.
              </div>
            )}
          </article>
          <article className="panel ranking-panel">
            <header>
              <h2>Faturamento por cliente</h2>
            </header>
            <Ranked
              rows={clientRanking}
              onSelect={(name) =>
                openDetails(
                  name,
                  currentPeriodRows.filter((row) => row.client === name),
                )
              }
            />
          </article>
          <article className="panel ranking-panel">
            <header>
              <h2>Faturamento por município</h2>
            </header>
            <Ranked
              rows={municipalityRanking}
              onSelect={(name) =>
                openDetails(
                  name,
                  currentPeriodRows.filter((row) => row.municipality === name),
                )
              }
            />
          </article>
          <article className="panel ranking-panel">
            <header>
              <h2>Faturamento por estado</h2>
            </header>
            <Ranked
              rows={stateRanking}
              onSelect={(name) =>
                openDetails(
                  name,
                  currentPeriodRows.filter((row) => row.state === name),
                )
              }
            />
          </article>
        </section>
        <footer>
          A operação é definida pela empresa. A UF representa a localização
          fictícia do cliente.
        </footer>
      </main>
      {dialog && (
        <DashboardDialog
          title={dialog}
          onClose={() => setDialog(null)}
          wide={dialog === "Notas e linhas"}
        >
          {dialog === "Notas e linhas" && (
            <Details
              rows={detail?.rows ?? currentPeriodRows}
              label={detail?.label ?? periodSelectionLabel}
            />
          )}
          {dialog === "Atualizar faturamento" && (
            <ImportDemo activeRows={dataRows} onApply={applyUpdate} />
          )}
          {dialog === "Histórico" && (
            <History entries={demoState.history} onReset={restoreBase} />
          )}
          {dialog === "Auditoria" && (
            <div className="audit-grid">
              <article>
                <span>Fonte ativa</span>
                <strong>
                  {demoState.history[0]?.file ?? "Base fictícia inicial"}
                </strong>
              </article>
              <article>
                <span>Linhas da base</span>
                <strong>{dataRows.length.toLocaleString("pt-BR")}</strong>
              </article>
              <article>
                <span>Clientes</span>
                <strong>{dataClientNames.length}</strong>
              </article>
              <article>
                <span>Períodos</span>
                <strong>
                  {periodOptions.reduce(
                    (total, period) => total + period.months.length,
                    0,
                  )}{" "}
                  meses
                </strong>
              </article>
            </div>
          )}
          {dialog === "Diagnóstico" && (
            <div className="diagnostic-list">
              <p className="ok">
                <i>✓</i>
                <span>
                  <strong>Base disponível</strong>
                  <small>
                    {dataRows.length.toLocaleString("pt-BR")} notas fictícias
                    carregadas.
                  </small>
                </span>
              </p>
              <p className="ok">
                <i>✓</i>
                <span>
                  <strong>Última emissão</strong>
                  <small>{updatedAtLabel}</small>
                </span>
              </p>
              <p className="ok">
                <i>✓</i>
                <span>
                  <strong>Armazenamento da demonstração</strong>
                  <small>
                    As atualizações são armazenadas na sessão desta aba.
                  </small>
                </span>
              </p>
            </div>
          )}
          {dialog === "Avisos por e-mail" && (
            <section className="demo-notification">
              <p>
                Prévia do aviso que acompanha uma atualização. O envio é
                simulado nesta demonstração.
              </p>
              <article className="history-card">
                <strong>Assunto: Indicadores de faturamento atualizados</strong>
                <p>Dados de demonstração consolidados até {updatedAtLabel}.</p>
                <p>
                  {demoState.history[0]
                    ? demoState.history[0].file
                    : "Base fictícia inicial carregada."}
                </p>
              </article>
            </section>
          )}
        </DashboardDialog>
      )}
    </div>
  );
}
