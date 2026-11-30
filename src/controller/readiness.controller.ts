import type { FindingSeverity, FindingStatus } from '@prisma/client';
import { handle, param, requireUserId } from './request.js';
import type { FindingWrite } from '../dto/readiness.dto.js';
import { ReadinessService } from '../service/readiness.service.js';

export class ReadinessController {
  constructor(private readonly readiness: ReadinessService) {}

  get = handle(async (req, res) => {
    res.status(200).json(await this.readiness.get(param(req, 'familyId'), requireUserId(req)));
  });

  calculate = handle(async (req, res) => {
    res.status(200).json(await this.readiness.calculate(param(req, 'familyId'), requireUserId(req)));
  });

  history = handle(async (req, res) => {
    res.status(200).json(await this.readiness.history(param(req, 'familyId'), requireUserId(req)));
  });

  listFindings = handle(async (req, res) => {
    res.status(200).json(
      await this.readiness.listFindings(
        param(req, 'familyId'),
        requireUserId(req),
        req.query.includeDeleted === 'true',
        req.query.status as FindingStatus | undefined,
        req.query.severity as FindingSeverity | undefined,
      ),
    );
  });

  createFinding = handle(async (req, res) => {
    res.status(201).json(await this.readiness.createFinding(param(req, 'familyId'), requireUserId(req), req.body as FindingWrite));
  });

  updateFinding = handle(async (req, res) => {
    res.status(200).json(await this.readiness.updateFinding(param(req, 'familyId'), param(req, 'findingId'), requireUserId(req), req.body as FindingWrite));
  });

  removeFinding = handle(async (req, res) => {
    await this.readiness.removeFinding(param(req, 'familyId'), param(req, 'findingId'), requireUserId(req));
    res.status(204).send();
  });

  resolveFinding = handle(async (req, res) => {
    res.status(200).json(await this.readiness.resolveFinding(param(req, 'familyId'), param(req, 'findingId'), requireUserId(req)));
  });

  getOnboarding = handle(async (req, res) => {
    res.status(200).json(await this.readiness.getOnboarding(param(req, 'familyId'), requireUserId(req)));
  });

  saveOnboarding = handle(async (req, res) => {
    const body = req.body as { completedPercentage: number };
    res.status(200).json(await this.readiness.saveOnboarding(param(req, 'familyId'), requireUserId(req), body.completedPercentage));
  });
}
