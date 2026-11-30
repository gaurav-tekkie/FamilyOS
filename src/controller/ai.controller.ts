import { handle, param, requireUserId } from './request.js';
import type { AskRequest } from '../dto/ai.dto.js';
import { AiService } from '../service/ai.service.js';

export class AiController {
  constructor(private readonly ai: AiService) {}

  ask = handle(async (req, res) => {
    res.status(200).json(await this.ai.ask(param(req, 'familyId'), requireUserId(req), req.body as AskRequest));
  });
}
