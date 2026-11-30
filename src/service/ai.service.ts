import type { AskRequest, AskResponse } from '../dto/ai.dto.js';
import { AiRepository } from '../repository/ai.repository.js';
import { FamilyService } from './families.service.js';

export class AiService {
  constructor(
    private readonly ai: AiRepository,
    private readonly families: FamilyService,
  ) {}

  async ask(familyId: string, actorId: string, input: AskRequest): Promise<AskResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const citations = await this.ai.search(familyId, input.query.trim());
    const topic = input.topic ?? null;
    const answer = citations.length
      ? `Found ${citations.length} family record${citations.length === 1 ? '' : 's'} related to "${input.query.trim()}".`
      : `No family records matched "${input.query.trim()}".`;
    return { answer, topic, citations };
  }
}
