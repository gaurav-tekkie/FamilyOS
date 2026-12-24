import type { DashboardService } from '../dashboard/dashboard.service.js';
import type { VaultScope } from '../families/family.service.js';
import { canViewDocument } from '../vault/permissions.js';
import type { FamilyService } from '../families/family.service.js';
import { buildEmergencyBrief } from './emergency-brief.js';
import type { AiRepository } from './ai.repository.js';
import { rankCitations } from './ai.search.js';
import type { FamilySnapshot } from './family-snapshot.js';
import type { AskCitation, AskRequest, AskResponse, EmergencyBrief } from './ai.types.js';

export class AiService {
  constructor(
    private readonly ai: AiRepository,
    private readonly families: FamilyService,
    private readonly dashboard: DashboardService,
  ) {}

  async ask(familyId: string, actorId: string, input: AskRequest): Promise<AskResponse> {
    const scope = await this.visibleScope(familyId, actorId);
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
    const snapshot = visibleSnapshot(await this.ai.snapshot(familyId), scope, actorId);
    const citations = rankCitations(snapshot, query, topic);
    for (const note of snapshot.confidential ?? []) {
      const visible = note.createdByUserId === actorId || scope.legacyNoteIds.has(note.id);
      if (!visible) continue;
      const haystack = `${note.instructionTitle} ${note.instructionText}`.toLowerCase();
      if (!haystack.includes(query.toLowerCase())) continue;
      citations.push({
        entityType: 'INSTRUCTION',
        entityId: note.id,
        title: note.instructionTitle,
        detail: 'Secure information',
        phone: null,
        vaultGroupId: null,
      });
    }
    const answer = citations.length
      ? `Found ${citations.length} family record${citations.length === 1 ? '' : 's'} for "${query}".`
      : `No family records matched "${query}".`;
    return { answer, topic, citations };
  }

  async emergency(familyId: string, actorId: string): Promise<EmergencyBrief> {
    const scope = await this.visibleScope(familyId, actorId);
    return buildEmergencyBrief(visibleSnapshot(await this.ai.snapshot(familyId), scope, actorId), actorId);
  }

  private async visibleScope(familyId: string, actorId: string) {
    const membership = await this.families.authorizeMember(familyId, actorId);
    return this.families.vaultScope(familyId, actorId, membership);
  }
}

function visibleSnapshot(snapshot: FamilySnapshot, scope: VaultScope, actorId: string): FamilySnapshot {
  const assets = snapshot.assets.filter((asset) => canViewDocument({
    actorId,
    createdByUserId: asset.createdByUserId,
    visibility: asset.visibility,
    sharedWithActor: scope.assetShares.has(asset.id),
    legacyReleased: scope.legacyReleased,
    actorIsExecutor: scope.actorIsExecutor,
    legacyGrant: scope.legacyAssetIds.has(asset.id),
  }));
  const visibleAssetIds = new Set(assets.map((asset) => asset.id));
    return {
    ...snapshot,
    confidential: snapshot.confidential.filter((note) => note.createdByUserId === actorId || scope.legacyNoteIds.has(note.id)),
    assets,
    documents: snapshot.documents.filter((document) => (
      Boolean(document.assetId && visibleAssetIds.has(document.assetId))
      || canViewDocument({
        actorId,
        createdByUserId: document.createdByUserId ?? document.uploadedById,
        visibility: document.visibility,
        sharedWithActor: scope.documentShares.has(document.id),
        legacyReleased: scope.legacyReleased,
        actorIsExecutor: scope.actorIsExecutor,
        legacyGrant: document.assetId ? false : scope.legacyDocumentIds.has(document.id),
      })
    )),
    nominees: (snapshot.nominees ?? []).filter((nominee) => visibleAssetIds.has(nominee.assetId)),
  };
}

function asksForReadiness(query: string): boolean {
  const text = query.toLowerCase();
  return /readiness/.test(text) || (/score/.test(text) && /family|vault|protected/.test(text));
}
