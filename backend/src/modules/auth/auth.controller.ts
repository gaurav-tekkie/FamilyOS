import { createReadStream } from 'node:fs';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/app-error.js';
import type {
  DeviceLoginInput,
  ForgotPasswordInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
  RegisterOtpInput,
  ResetPasswordInput,
  UpdateUserInput,
} from './auth.types.js';
import type { AuthService } from './auth.service.js';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  requestRegisterOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.requestRegisterOtp(req.body as RegisterOtpInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.register(req.body as RegisterInput);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.login(req.body as LoginInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.refresh(req.body as RefreshInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.forgotPassword(req.body as ForgotPasswordInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.resetPassword(req.body as ResetPasswordInput);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  enableDeviceLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.enableDeviceLogin(requireUserId(req));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  deviceLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.deviceLogin(req.body as DeviceLoginInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  disableDeviceLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.disableDeviceLogin(requireUserId(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.logout(requireUserId(req), requireAccessTokenId(req));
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
      const user = await this.authService.updateCurrentUser(requireUserId(req), req.body as UpdateUserInput);
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  setPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const file = req.file;
      if (!file) {
        throw new AppError(400, 'Bad Request', 'Choose a photo');
      }
      const user = await this.authService.setPhoto(requireUserId(req), file.buffer, file.mimetype);
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  photo = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const photo = await this.authService.openPhoto(requireUserId(req));
      res.setHeader('Content-Type', photo.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=60');
      const stream = createReadStream(photo.path);
      stream.on('error', next);
      stream.pipe(res);
    } catch (error) {
      next(error);
    }
  };

  deleteMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.deleteCurrentUser(requireUserId(req), requireAccessTokenId(req));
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

function requireAccessTokenId(req: Request): string {
  if (!req.accessTokenId) {
    throw new AppError(401, 'Unauthorized', 'Invalid token');
  }
  return req.accessTokenId;
}
