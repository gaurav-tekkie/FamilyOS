import { handle, param, requireUserId } from './request.js';
import type { LegacyRuleWrite } from '../dto/legacy.dto.js';
import { LegacyService } from '../service/legacy.service.js';

export class LegacyController {
  constructor(private readonly legacy: LegacyService) {}

  get = handle(async (req, res) => {
    res.status(200).json(await this.legacy.get(param(req, 'familyId'), requireUserId(req)));
  });

  save = handle(async (req, res) => {
    res.status(200).json(await this.legacy.save(param(req, 'familyId'), requireUserId(req), req.body as LegacyRuleWrite));
  });
}
