import type { NextFunction, Request, Response } from 'express';
import type { LoginInput, RefreshInput, RegisterInput, UpdateUserInput } from '../dto/auth.dto.js';
import { AppError } from '../exception/app-error.js';
import { AuthService } from '../service/auth.service.js';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as RegisterInput;
      const result = await this.authService.register(body);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as LoginInput;
      const result = await this.authService.login(body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as RefreshInput;
      const result = await this.authService.refresh(body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.accessTokenId) {
        throw new AppError(401, 'Unauthorized', 'Invalid token');
      }
      await this.authService.logout(requireUserId(req), req.accessTokenId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.authService.currentUser(requireUserId(req));
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as UpdateUserInput;
      const user = await this.authService.updateCurrentUser(requireUserId(req), body);
      res.status(200).json(user);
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
