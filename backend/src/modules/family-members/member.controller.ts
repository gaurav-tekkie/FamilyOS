import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/app-error.js';
import type { MemberService } from './member.service.js';
import type { CreateMemberInput, UpdateMemberInput } from './members.types.js';

export class MemberController {
  constructor(private readonly members: MemberService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const includeDeleted = (req.query as { includeDeleted?: boolean }).includeDeleted === true;
      const members = await this.members.list(param(req, 'familyId'), requireUserId(req), includeDeleted);
      res.status(200).json(members);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const member = await this.members.create(param(req, 'familyId'), requireUserId(req), req.body as CreateMemberInput);
      res.status(201).json(member);
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const member = await this.members.get(param(req, 'familyId'), param(req, 'memberId'), requireUserId(req));
      res.status(200).json(member);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const member = await this.members.update(
        param(req, 'familyId'),
        param(req, 'memberId'),
        requireUserId(req),
        req.body as UpdateMemberInput,
      );
      res.status(200).json(member);
    } catch (error) {
      next(error);
    }
  };

  restore = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const member = await this.members.restore(param(req, 'familyId'), param(req, 'memberId'), requireUserId(req));
      res.status(200).json(member);
    } catch (error) {
      next(error);
    }
  };

  purge = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.members.purge(param(req, 'familyId'), param(req, 'memberId'), requireUserId(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.members.remove(param(req, 'familyId'), param(req, 'memberId'), requireUserId(req));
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
