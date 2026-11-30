import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/app-error.js';
import type { CreateFamilyInput, CreateMembershipInput, UpdateFamilyInput, UpdateMembershipInput } from './families.types.js';
import type { FamilyService } from './family.service.js';

export class FamilyController {
  constructor(private readonly families: FamilyService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.status(200).json(await this.families.listFamilies(requireUserId(req)));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const family = await this.families.createFamily(requireUserId(req), req.body as CreateFamilyInput);
      res.status(201).json(family);
    } catch (error) {
      next(error);
    }
  };

  checkIn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const family = await this.families.checkIn(param(req, 'familyId'), requireUserId(req));
      res.status(200).json(family);
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const family = await this.families.getFamily(param(req, 'familyId'), requireUserId(req));
      res.status(200).json(family);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const family = await this.families.updateFamily(param(req, 'familyId'), requireUserId(req), req.body as UpdateFamilyInput);
      res.status(200).json(family);
    } catch (error) {
      next(error);
    }
  };

  listMemberships = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const memberships = await this.families.listMemberships(param(req, 'familyId'), requireUserId(req));
      res.status(200).json(memberships);
    } catch (error) {
      next(error);
    }
  };

  addMembership = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const membership = await this.families.addMembership(
        param(req, 'familyId'),
        requireUserId(req),
        req.body as CreateMembershipInput,
      );
      res.status(201).json(membership);
    } catch (error) {
      next(error);
    }
  };

  updateMembership = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const membership = await this.families.updateMembership(
        param(req, 'familyId'),
        param(req, 'membershipId'),
        requireUserId(req),
        req.body as UpdateMembershipInput,
      );
      res.status(200).json(membership);
    } catch (error) {
      next(error);
    }
  };

  removeMembership = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.families.removeMembership(param(req, 'familyId'), param(req, 'membershipId'), requireUserId(req));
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
