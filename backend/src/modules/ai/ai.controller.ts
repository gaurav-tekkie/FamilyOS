import { handle, param, requireUserId } from '../../utils/http.js';
import type { AskRequest } from './ai.types.js';
import type { AiService } from './ai.service.js';

export class AiController {
  constructor(private readonly ai: AiService) {}

  ask = handle(async (req, res) => {
    res.status(200).json(await this.ai.ask(param(req, 'familyId'), requireUserId(req), req.body as AskRequest));
  });

  emergency = handle(async (req, res) => {
    res.status(200).json(await this.ai.emergency(param(req, 'familyId'), requireUserId(req)));
  });
}
