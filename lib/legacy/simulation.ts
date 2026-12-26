import { api } from '@/lib/api/client';

export type SimulationStatus = {
  enabled: boolean;
  authorized: boolean;
  reason: string;
  scenarioReady?: boolean;
  canCreate?: boolean;
};

export type SimulationDashboard = {
  title: string;
  warning: string;
  familyName: string;
  virtualNow: string | null;
  members: Array<{ fullName: string; email: string | null }>;
  planStatus: string | null;
  inactivityDays: number | null;
  caseState: string | null;
  holdReason: string | null;
  helpers: Array<{ status: string; expiresAt: string }>;
  grantCount: number;
  simulatedContacts: Array<{ purpose: string; channel: string; status: string }>;
  disputeCorrections?: Array<{ status: string }>;
  events: Array<{ eventType: string; message: string; createdAt: string }>;
  nextAction: string;
};

export function simulationStatus(): Promise<SimulationStatus> {
  return api<SimulationStatus>('/legacy-simulation/status');
}

export function createSimulationScenario(): Promise<{ familyName: string; accounts: Array<{ fullName: string; email: string }> }> {
  return api('/legacy-simulation/scenario', { method: 'POST' });
}

export function simulationDashboard(): Promise<SimulationDashboard> {
  return api<SimulationDashboard>('/legacy-simulation/dashboard');
}

export function advanceSimulationClock(step: 'MISSED_CHECK_IN' | 'AFTER_GRACE' | 'AFTER_FINAL' | 'EXPIRE_HELPERS'): Promise<SimulationDashboard> {
  return api<SimulationDashboard>('/legacy-simulation/clock', { method: 'POST', body: { step } });
}

export function evaluateCurrentStage(): Promise<SimulationDashboard> {
  return api<SimulationDashboard>('/legacy-simulation/evaluate', { method: 'POST' });
}

export function simulateOwnerNotice(
  purpose: 'GRACE_OWNER' | 'FINAL_OWNER',
  outcome: 'SIMULATED_DELIVERED' | 'UNCONFIRMED',
): Promise<SimulationDashboard> {
  return api<SimulationDashboard>('/legacy-simulation/owner-notice', { method: 'POST', body: { purpose, outcome } });
}
