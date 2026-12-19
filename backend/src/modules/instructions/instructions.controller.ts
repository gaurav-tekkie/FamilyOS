import type { InstructionCategory } from '@prisma/client';
import { handle, param, queryFlag, requireUserId } from '../../utils/http.js';
import type { ConfidentialWrite, InstructionWrite } from './instructions.types.js';
import type { InstructionService } from './instructions.service.js';

export class InstructionController {
  constructor(private readonly instructions: InstructionService) {}

  list = handle(async (req, res) => {
    res.status(200).json(await this.instructions.list(param(req, 'familyId'), requireUserId(req), queryFlag(req.query.includeDeleted), req.query.category as InstructionCategory | undefined));
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.instructions.create(param(req, 'familyId'), requireUserId(req), req.body as InstructionWrite));
  });

  get = handle(async (req, res) => {
    res.status(200).json(await this.instructions.get(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req)));
  });

  update = handle(async (req, res) => {
    res.status(200).json(await this.instructions.update(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req), req.body as InstructionWrite));
  });

  remove = handle(async (req, res) => {
    await this.instructions.remove(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(204).send();
  });

  restore = handle(async (req, res) => {
    res.status(200).json(await this.instructions.restore(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req)));
  });

  listConfidential = handle(async (req, res) => {
    res.status(200).json(await this.instructions.listConfidential(param(req, 'familyId'), requireUserId(req), queryFlag(req.query.includeDeleted)));
  });

  createConfidential = handle(async (req, res) => {
    res.status(201).json(await this.instructions.createConfidential(param(req, 'familyId'), requireUserId(req), req.body as ConfidentialWrite));
  });

  getConfidential = handle(async (req, res) => {
    res.status(200).json(await this.instructions.getConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req)));
  });

  updateConfidential = handle(async (req, res) => {
    res.status(200).json(await this.instructions.updateConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req), req.body as ConfidentialWrite));
  });

  removeConfidential = handle(async (req, res) => {
    await this.instructions.removeConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(204).send();
  });

  restoreConfidential = handle(async (req, res) => {
    res.status(200).json(await this.instructions.restoreConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req)));
  });

  release = handle(async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : undefined;
    res.status(200).json(await this.instructions.release(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req), password));
  });

  audit = handle(async (req, res) => {
    res.status(200).json(await this.instructions.audit(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req)));
  });
}
