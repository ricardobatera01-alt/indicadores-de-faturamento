export type FilterCubeRow = {
  year: number;
  month: string;
  day: number;
  company: "ALFA" | "BETA" | "GAMA";
  billing: "CONTRATO" | "EVENTUAL";
  receipt: "BOLETO" | "CARTEIRA";
  invoice: "SERVICO" | "MANUAL";
  invoiceNumber?: string;
  recordId?: string;
  pendingFiscal?: boolean;
  pendingReason?: string;
  billingDocument?: string;
  client: string;
  municipality: string;
  state: string;
  clientType: "PJ" | "PF";
  gross: number;
  net?: number;
  taxes?: number;
  issRetained?: number;
  pisRetained?: number;
  cofinsRetained?: number;
  csllRetained?: number;
  irRetained?: number;
  inssRetained?: number;
  withholdings?: number;
  records?: number;
};

const companies = ["ALFA", "BETA", "GAMA"] as const;
const cities = ["Município A", "Município B", "Município C", "Município D"];
export const clientNames = Array.from(
  { length: 64 },
  (_, index) => "CLIENTE DEMO " + String(index + 1).padStart(3, "0"),
);
const yearMonths = [2023, 2024, 2025];
export const availablePeriods = yearMonths.map((year) => ({
  year,
  months: Array.from({ length: year === 2025 ? 11 : 12 }, (_, index) =>
    String(index + 1).padStart(2, "0"),
  ),
}));

let seed = 231198;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const decimal = (cents: number) => cents / 100;
const monthlyCounts = [
  115, 145, 155, 122, 160, 138, 148, 128, 150, 157, 74, 126,
];

export const filterCube: FilterCubeRow[] = availablePeriods.flatMap(
  ({ year, months }) =>
    months.flatMap((month, monthIndex) =>
      companies.flatMap((company, companyIndex) => {
        const partial = year === 2025 && month === "11";
        const lastDay = partial
          ? 14
          : new Date(year, Number(month), 0).getDate();
        const count = partial
          ? [31, 16, 13][companyIndex]
          : Math.round(
              monthlyCounts[monthIndex] * [1, 0.75, 0.81][companyIndex],
            );
        return Array.from({ length: count }, (_, index) => {
          const clientIndex = Math.floor(random() * clientNames.length);
          const grossCents = Math.round(
            (50000 + random() * 450000) *
              [1.19, 0.87, 0.94][companyIndex] *
              (0.84 + random() * 0.3),
          );
          const taxes = Math.round(grossCents * 0.045);
          const iss = index % 3 ? 0 : Math.round(grossCents * 0.025);
          const pis = index % 4 ? Math.round(grossCents * 0.0065) : 0;
          const cofins = pis ? Math.round(grossCents * 0.03) : 0;
          const csll = pis ? Math.round(grossCents * 0.01) : 0;
          const ir = pis ? Math.round(grossCents * 0.015) : 0;
          const inss = index % 11 ? 0 : Math.round(grossCents * 0.09);
          const retention = iss + pis + cofins + csll + ir + inss;
          return {
            year,
            month,
            day: index === 0 ? lastDay : 1 + Math.floor(random() * lastDay),
            company,
            client: clientNames[clientIndex],
            municipality: cities[clientIndex % cities.length],
            state: ["UF A", "UF B"][clientIndex % 2],
            clientType: clientIndex % 8 ? "PJ" : "PF",
            billing: index % 4 ? "CONTRATO" : "EVENTUAL",
            receipt: index % 5 ? "BOLETO" : "CARTEIRA",
            invoice: index % 9 ? "SERVICO" : "MANUAL",
            invoiceNumber:
              "DEMO-" +
              year +
              month +
              "-" +
              (companyIndex + 1) +
              "-" +
              String(index + 1).padStart(3, "0"),
            gross: decimal(grossCents),
            net: decimal(grossCents - retention),
            taxes: decimal(taxes),
            issRetained: decimal(iss),
            pisRetained: decimal(pis),
            cofinsRetained: decimal(cofins),
            csllRetained: decimal(csll),
            irRetained: decimal(ir),
            inssRetained: decimal(inss),
            withholdings: decimal(retention),
            records: 1,
          };
        });
      }),
    ),
);
