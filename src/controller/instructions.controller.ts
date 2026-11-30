import type { InstructionCategory } from '@prisma/client';
import { handle, param, requireUserId } from './request.js';
import type { ConfidentialWrite, InstructionWrite } from '../dto/instructions.dto.js';
import { InstructionService } from '../service/instructions.service.js';

export class InstructionController {
  constructor(private readonly instructions: InstructionService) {}

  list = handle(async (req, res) => {
    const rows = await this.instructions.list(
      param(req, 'familyId'),
      requireUserId(req),
      req.query.includeDeleted === 'true',
      req.query.category as InstructionCategory | undefined,
    );
    res.status(200).json(rows);
  });

  create = handle(async (req, res) => {
    const row = await this.instructions.create(param(req, 'familyId'), requireUserId(req), req.body as InstructionWrite);
    res.status(201).json(row);
  });

  get = handle(async (req, res) => {
    const row = await this.instructions.get(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(200).json(row);
  });

  update = handle(async (req, res) => {
    const row = await this.instructions.update(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req), req.body as InstructionWrite);
    res.status(200).json(row);
  });

  remove = handle(async (req, res) => {
    await this.instructions.remove(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(204).send();
  });

  listConfidential = handle(async (req, res) => {
    const rows = await this.instructions.listConfidential(param(req, 'familyId'), requireUserId(req), req.query.includeDeleted === 'true');
    res.status(200).json(rows);
  });

  createConfidential = handle(async (req, res) => {
    const row = await this.instructions.createConfidential(param(req, 'familyId'), requireUserId(req), req.body as ConfidentialWrite);
    res.status(201).json(row);
  });

  getConfidential = handle(async (req, res) => {
    const row = await this.instructions.getConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(200).json(row);
  });

  updateConfidential = handle(async (req, res) => {
    const row = await this.instructions.updateConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req), req.body as ConfidentialWrite);
    res.status(200).json(row);
  });

  removeConfidential = handle(async (req, res) => {
    await this.instructions.removeConfidential(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(204).send();
  });

  release = handle(async (req, res) => {
    const row = await this.instructions.release(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(200).json(row);
  });

  audit = handle(async (req, res) => {
    const rows = await this.instructions.audit(param(req, 'familyId'), param(req, 'instructionId'), requireUserId(req));
    res.status(200).json(rows);
  });
}
