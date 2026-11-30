import type { DashboardService } from '../dashboard/dashboard.service.js';
import type { FamilyService } from '../families/family.service.js';
import { buildEmergencyBrief } from './emergency-brief.js';
import type { AiRepository } from './ai.repository.js';
import type { AskCitation, AskRequest, AskResponse, EmergencyBrief } from './ai.types.js';

export class AiService {
  constructor(
    private readonly ai: AiRepository,
    private readonly families: FamilyService,
    private readonly dashboard: DashboardService,
  ) {}

  async ask(familyId: string, actorId: string, input: AskRequest): Promise<AskResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const query = input.query.trim();
    const topic = input.topic ?? null;
    if (asksForReadiness(query)) {
      const summary = await this.dashboard.summary(actorId);
      const score = Math.round(summary.overallScore ?? 0);
      const citation: AskCitation = {
        entityType: 'READINESS',
        entityId: summary.family.id,
        title: 'Family readiness',
        detail: `${score}%`,
        phone: null,
        vaultGroupId: null,
      };
      return { answer: `Family readiness is ${score}%.`, topic, citations: [citation] };
    }
    const citations = await this.ai.search(familyId, query, topic);
    const answer = citations.length
      ? `Found ${citations.length} family record${citations.length === 1 ? '' : 's'} for "${query}".`
      : `No family records matched "${query}".`;
    return { answer, topic, citations };
  }

  async emergency(familyId: string, actorId: string): Promise<EmergencyBrief> {
    await this.families.authorizeMember(familyId, actorId);
    return buildEmergencyBrief(await this.ai.snapshot(familyId));
  }
}

function asksForReadiness(query: string): boolean {
  const text = query.toLowerCase();
  return /readiness/.test(text) || (/score/.test(text) && /family|vault|protected/.test(text));
}
