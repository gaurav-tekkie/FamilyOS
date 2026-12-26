import { prisma } from '../../config/prisma.js';

export const SIMULATION_FAMILY_NAME = 'Legacy Simulation Household';
export const SIMULATION_EMAILS = [
  'legacy.sim.owner@example.test',
  'legacy.sim.helper.a@example.test',
  'legacy.sim.helper.b@example.test',
  'legacy.sim.recipient@example.test',
] as const;

export type SimulationEnvironment = {
  ok: boolean;
  reason: string;
};

export function simulationFlagsReady(): SimulationEnvironment {
  if (process.env.NODE_ENV === 'production') return { ok: false, reason: 'production' };
  if (process.env.FAMILYOS_TEST_DB !== '1') return { ok: false, reason: 'test-db-flag' };
  if (process.env.LEGACY_SIMULATION !== 'true') return { ok: false, reason: 'simulation-flag' };
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return { ok: false, reason: 'database' };
  try {
    const name = new URL(databaseUrl).pathname.replace(/^\//, '');
    if (name !== 'familyos_test') return { ok: false, reason: 'database-name' };
  } catch {
    return { ok: false, reason: 'database-name' };
  }
  return { ok: true, reason: 'ready' };
}

export async function readSimulationEnvironment(): Promise<SimulationEnvironment> {
  const flags = simulationFlagsReady();
  if (!flags.ok) return flags;
  const rows = await prisma.$queryRaw<Array<{ current_database: string }>>`SELECT current_database()`;
  if (rows[0]?.current_database !== 'familyos_test') return { ok: false, reason: 'connected-database' };
  return { ok: true, reason: 'ready' };
}

export async function simulationHouseholdId(): Promise<string | null> {
  const env = await readSimulationEnvironment();
  if (!env.ok) return null;
  const row = await prisma.legacySimulationHousehold.findFirst({
    where: { family: { familyName: SIMULATION_FAMILY_NAME } },
    select: { familyId: true },
  });
  if (!row) return null;
  if (!(await householdIsSynthetic(row.familyId))) return null;
  return row.familyId;
}

export async function householdIsSynthetic(familyId: string): Promise<boolean> {
  const family = await prisma.family.findUnique({
    where: { id: familyId },
    select: {
      familyName: true,
      memberships: { select: { user: { select: { email: true } } } },
    },
  });
  if (!family || family.familyName !== SIMULATION_FAMILY_NAME) return false;
  const emails = family.memberships.map((row) => row.user.email?.toLowerCase() ?? '');
  if (emails.length === 0) return false;
  return emails.every((email) => (SIMULATION_EMAILS as readonly string[]).includes(email));
}

export async function actorInSimulationHousehold(userId: string): Promise<boolean> {
  const familyId = await simulationHouseholdId();
  if (!familyId) return false;
  const membership = await prisma.familyMembership.findFirst({
    where: { familyId, userId },
    select: { id: true },
  });
  return Boolean(membership);
}

export async function legacyActionNow(familyId: string): Promise<Date> {
  const env = await readSimulationEnvironment();
  if (!env.ok) return new Date();
  const householdId = await simulationHouseholdId();
  if (!householdId || householdId !== familyId) return new Date();
  const clock = await prisma.legacySimulationHousehold.findUnique({ where: { familyId } });
  return clock?.virtualNow ?? new Date();
}

export async function simulatedOwnerContactConfirmed(caseId: string, purpose: 'GRACE_OWNER' | 'FINAL_OWNER'): Promise<boolean> {
  const env = await readSimulationEnvironment();
  if (!env.ok) return false;
  const current = await prisma.legacyVerificationCase.findUnique({
    where: { id: caseId },
    select: { familyId: true },
  });
  if (!current) return false;
  const householdId = await simulationHouseholdId();
  if (!householdId || householdId !== current.familyId) return false;
  const confirmed = await prisma.legacySimulationContact.count({
    where: {
      familyId: current.familyId,
      caseId,
      purpose,
      channel: 'SIMULATED',
      status: 'SIMULATED_DELIVERED',
    },
  });
  return confirmed > 0;
}
