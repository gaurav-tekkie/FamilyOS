import type { NextFunction, Request, Response } from 'express';
import type { CreateMemberInput, UpdateMemberInput } from '../dto/members.dto.js';
import { AppError } from '../exception/app-error.js';
import { MemberService } from '../service/members.service.js';

export class MemberController {
  constructor(private readonly members: MemberService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const members = await this.members.list(param(req, 'familyId'), requireUserId(req));
      res.status(200).json(members);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as CreateMemberInput;
      const member = await this.members.create(param(req, 'familyId'), requireUserId(req), body);
      res.status(201).json(member);
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const member = await this.members.get(param(req, 'memberId'), requireUserId(req));
      res.status(200).json(member);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as UpdateMemberInput;
      const member = await this.members.update(param(req, 'memberId'), requireUserId(req), body);
      res.status(200).json(member);
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.members.remove(param(req, 'memberId'), requireUserId(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };
}

function requireUserId(req: Request): string {
  if (!req.userId) {
    throw new AppError(401, 'Unauthorized', 'Invalid token');
  }
  return req.userId;
}

function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string') {
    throw new AppError(400, 'Bad Request', `${name} is required`);
  }
  return value;
}
