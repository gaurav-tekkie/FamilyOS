export const household = {
  netWorth: 48_600_000,
  quarterChange: 2.4,
  liquidityMonths: 18,
  readiness: 72,
  principals: 2,
};

export const attention = [
  {
    title: 'Revocable trust restatement',
    detail: 'Counsel draft is in review. Principals have not signed.',
    status: 'In review' as const,
  },
  {
    title: 'Life insurance beneficiary audit',
    detail: 'Two policies still name a prior entity.',
    status: 'Open' as const,
  },
  {
    title: 'Annual family meeting',
    detail: 'Agenda is set for the next generation briefing.',
    status: 'Complete' as const,
  },
];

export const allocation = [
  { label: 'Public markets', weight: 0.38, value: 18_470_000 },
  { label: 'Private equity', weight: 0.22, value: 10_690_000 },
  { label: 'Real estate', weight: 0.18, value: 8_750_000 },
  { label: 'Cash & reserves', weight: 0.12, value: 5_830_000 },
  { label: 'Alternatives', weight: 0.1, value: 4_860_000 },
];

export const holdings = [
  { name: 'Global equity sleeve', owner: 'Revocable trust', value: 12_400_000, sleeve: 'Public markets' },
  { name: 'Municipal bond ladder', owner: 'Joint taxable', value: 4_150_000, sleeve: 'Public markets' },
  { name: 'Growth fund VII', owner: 'Family LP', value: 6_200_000, sleeve: 'Private equity' },
  { name: 'Primary residence', owner: 'Qualified personal residence trust', value: 6_800_000, sleeve: 'Real estate' },
  { name: 'Operating reserves', owner: 'Treasury account', value: 3_250_000, sleeve: 'Cash & reserves' },
];

export const members = [
  {
    name: 'Elena',
    role: 'Principal',
    generation: 'G1',
    note: 'Decision maker for investments, philanthropy, and the estate plan.',
  },
  {
    name: 'James',
    role: 'Principal',
    generation: 'G1',
    note: 'Co-trustee. Leads the operating business and insurance review.',
  },
  {
    name: 'Maya',
    role: 'Next generation',
    generation: 'G2',
    note: 'Beneficiary. Preparing for a seat on the family council.',
  },
  {
    name: 'Owen',
    role: 'Next generation',
    generation: 'G2',
    note: 'Beneficiary. Education trust distributions begin next year.',
  },
];

export const readinessItems = [
  { area: 'Estate documents', item: 'Wills and revocable trusts current', status: 'In review' as const },
  { area: 'Estate documents', item: 'Powers of attorney and health directives', status: 'Complete' as const },
  { area: 'Liquidity', item: 'Eighteen months of reserves identified', status: 'Complete' as const },
  { area: 'Insurance', item: 'Beneficiary designations match the plan', status: 'Open' as const },
  { area: 'Governance', item: 'Family council charter adopted', status: 'In review' as const },
  { area: 'Tax', item: 'Annual gift and entity filings scheduled', status: 'Complete' as const },
  { area: 'Succession', item: 'Letter of wishes drafted for trustees', status: 'Open' as const },
];

export const legacyPillars = [
  {
    title: 'Purpose',
    body: 'Keep the family independent, educated, and able to make decisions together without relying on a single principal.',
  },
  {
    title: 'Capital',
    body: 'Preserve purchasing power first. Take risk only where the household can hold the investment through a full cycle.',
  },
  {
    title: 'People',
    body: 'Prepare the next generation before transferring control. Responsibility comes with information, not only with assets.',
  },
  {
    title: 'Giving',
    body: 'Direct a defined share of annual realized gains to education and local community institutions.',
  },
];

export const legacyDocuments = [
  { title: 'Letter of wishes', owner: 'Trustees', state: 'Outline only' },
  { title: 'Family constitution', owner: 'Family council', state: 'Not started' },
  { title: 'Philanthropy policy', owner: 'Principals', state: 'Draft principles' },
  { title: 'Business succession note', owner: 'Operating company', state: 'With counsel' },
];
