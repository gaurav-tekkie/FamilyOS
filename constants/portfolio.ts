export const household = {
  office: 'Ashworth Family Office',
  greeting: 'Good afternoon',
  period: 'Fourth quarter 2026',
  netWorth: 48_600_000,
  quarterChange: 0.024,
  liquidity: 6_200_000,
  illiquidShare: 0.74,
  cashYield: 0.041,
};

export const allocation = [
  { label: '✅ Critical Assets Accessible' },
  { label: '✅ Insurance Documented' },
  { label: '✅ Emergency Contacts Ready' },
  { label: '⚠ 2 Investments Missing Nominee' },
];

export const agenda = [
  {
    when: '+3',
    title: 'Add nominees to investments',
    detail: 'Highest impact action remaining',
  },
  {
    when: '+5',
    title: 'Upload family will',
    detail: 'Critical for family continuity',
  },
  {
    when: '90%',
    title: 'Reach Target Readiness',
    detail: 'Unlock Vault Excellence Badge',
  },
];

export const holdings = [
  {
    name: 'Axis Bank Savings',
    sleeve: 'Bank Account',
    value: 14_200_000,
    note: 'Primary household savings account',
  },
  {
    name: 'HDFC Mutual Fund',
    sleeve: 'Investment',
    value: 12_100_000,
    note: 'Long-term wealth creation investments',
  },
  {
    name: 'Family Home',
    sleeve: 'Property',
    value: 8_400_000,
    note: 'Primary family residence',
  },
  {
    name: 'Term Insurance',
    sleeve: 'Insurance',
    value: 6_800_000,
    note: '₹1 Cr family protection policy',
  },
  {
    name: 'PPF Account',
    sleeve: 'Retirement',
    value: 4_100_000,
    note: 'Retirement savings account',
  },
  {
    name: 'Emergency Fund',
    sleeve: 'Emergency Fund',
    value: 3_000_000,
    note: 'Emergency cash reserve',
  },
];

export const simulation = [
  '✅ Day 1: Insurance located',
  '✅ Day 7: Essential bills covered',
  '⚠ Day 30: Legacy gaps remain',
];

export const pillars = [
  { title: 'Protection', score: '90' },
  { title: 'Assets', score: '85' },
  { title: 'Emergency', score: '70' },
  { title: 'Legacy', score: '40' },
];


export const members = [
  {
    initials: 'GG',
    name: 'Gaurav Gera',
    role: 'Primary Financial Manager',
    focus: 'Family continuity planning',
  },
  {
    initials: 'PG',
    name: 'Parul Gera',
    role: 'Spouse',
    focus: 'Family operations and executor backup',
  },
  {
    initials: 'AG',
    name: 'Audvik Gera',
    role: 'Child',
    focus: 'Future beneficiary',
  },
  {
    initials: 'BG',
    name: 'Bhavik Gera',
    role: 'Child',
    focus: 'Future beneficiary',
  },
];

export const governance = [
  { title: 'Family council', detail: 'Quarterly · next sitting 3 December' },
  { title: 'Investment committee', detail: 'Monthly · four voting members' },
  { title: 'Distribution policy', detail: 'Active · reviewed each January' },
];

export const readinessScore = 0.82;

export const readinessItems = [
  {
    title: '2 Assets Missing Nominee',
    detail: 'Action required to improve continuity',
    status: 'Due' as const,
  },
  {
    title: 'Family Will Missing',
    detail: 'Critical legacy document not found',
    status: 'Open' as const,
  },
  {
    title: 'Secondary Emergency Contact Missing',
    detail: 'Add backup emergency contact',
    status: 'Due' as const,
  },
  {
    title: 'Emergency Contacts Available',
    detail: 'Primary emergency contact configured',
    status: 'In place' as const,
  },
];

export const principles = [
  { title: 'Stewardship', detail: 'Capital is held for the household and the people it supports, with a bias toward durability.' },
  { title: 'Clarity', detail: 'Every principal can see what is owned, what is committed, and what requires a decision.' },
  { title: 'Continuity', detail: 'The next generation learns the balance sheet before they inherit authority over it.' },
];

export const philanthropy = [
  { name: 'Donor-advised fund', detail: 'Annual grant budget', value: '$420k' },
  { name: 'Ashworth scholarship', detail: 'Two awards each spring', value: '$80k' },
  { name: 'Civic arts pledge', detail: 'Committed through 2028', value: '$150k' },
];

export const archive = [
  { title: 'Family constitution', detail: 'Adopted 2019 · amendment due 2027' },
  { title: 'Letter of wishes', detail: 'Stored with estate counsel' },
  { title: 'Philanthropy memo', detail: 'Purpose, pace, and decision rights' },
];
