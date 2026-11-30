import { handle, param, requireUserId } from '../../utils/http.js';
import type { LegacyRuleWrite } from './legacy.types.js';
import type { LegacyService } from './legacy.service.js';

export class LegacyController {
  constructor(private readonly legacy: LegacyService) {}

  get = handle(async (req, res) => {
    res.status(200).json(await this.legacy.get(param(req, 'familyId'), requireUserId(req)));
  });

  save = handle(async (req, res) => {
    res.status(200).json(await this.legacy.save(param(req, 'familyId'), requireUserId(req), req.body as LegacyRuleWrite));
  });

  list = handle(async (req, res) => {
    res.status(200).json(await this.legacy.list(param(req, 'familyId'), requireUserId(req)));
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.legacy.create(param(req, 'familyId'), requireUserId(req), req.body as LegacyRuleWrite));
  });

  update = handle(async (req, res) => {
    res.status(200).json(await this.legacy.update(param(req, 'familyId'), param(req, 'ruleId'), requireUserId(req), req.body as Partial<LegacyRuleWrite>));
  });

  remove = handle(async (req, res) => {
    await this.legacy.remove(param(req, 'familyId'), param(req, 'ruleId'), requireUserId(req));
    res.status(204).send();
  });
}
