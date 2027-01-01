import type { NextFunction, Request, Response } from 'express';
import { sendStoredPhoto } from '../families/photo-response.js';
import { AppError } from '../../utils/app-error.js';
import { clearRefreshCookie, isTrustedWebClient, readRefreshCookie, setRefreshCookie } from './refresh-cookie.js';
import { isAllowedOrigin } from '../../middleware/cors.js';
import type {
  DeviceLoginDisableInput,
  DeviceLoginEnableInput,
  DeviceLoginInput,
  EmailChangeInput,
  EmailVerifyInput,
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
      rememberWebRefresh(req, res, result.refreshToken);
      res.status(201).json(publicAuth(req, result));
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.login(req.body as LoginInput);
      rememberWebRefresh(req, res, result.refreshToken);
      res.status(200).json(publicAuth(req, result));
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = req.body as RefreshInput;
      const cookieToken = readRefreshCookie(req);
      const origin = req.header('origin');
      if (origin && !isAllowedOrigin(origin)) {
        throw new AppError(403, 'Forbidden', 'Origin is not allowed');
      }
      if (!body.refreshToken && cookieToken && req.header('x-familyos-client') !== 'web') {
        throw new AppError(401, 'Unauthorized', 'Invalid refresh token');
      }
      const result = await this.authService.refresh({ refreshToken: body.refreshToken ?? cookieToken ?? undefined });
      rememberWebRefresh(req, res, result.refreshToken);
      res.status(200).json(publicAuth(req, result));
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
      const result = await this.authService.enableDeviceLogin(requireUserId(req), req.body as DeviceLoginEnableInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  deviceLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.deviceLogin(req.body as DeviceLoginInput);
      rememberWebRefresh(req, res, result.refreshToken);
      res.status(200).json(publicAuth(req, result));
    } catch (error) {
      next(error);
    }
  };

  disableDeviceLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.disableDeviceLogin(requireUserId(req), req.body as DeviceLoginDisableInput);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as { refreshToken?: string; deviceToken?: string };
      const refreshToken = body.refreshToken ?? readRefreshCookie(req) ?? undefined;
      await this.authService.logout(
        requireUserId(req),
        requireAccessTokenId(req),
        requireAccessTokenExpiry(req),
        refreshToken,
        body.deviceToken,
      );
      clearRefreshCookie(res);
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

  requestEmailVerification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.requestEmailVerification(requireUserId(req));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.authService.verifyEmail(requireUserId(req), req.body as EmailVerifyInput);
      res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  changeEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.authService.changeEmail(requireUserId(req), req.body as EmailChangeInput);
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
      sendStoredPhoto(res, photo, next);
    } catch (error) {
      next(error);
    }
  };

  deletePhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.deletePhoto(requireUserId(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };

  deleteMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.authService.deleteCurrentUser(requireUserId(req), requireAccessTokenId(req));
      clearRefreshCookie(res);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };
}

function rememberWebRefresh(req: Request, res: Response, refreshToken: string): void {
  if (isTrustedWebClient(req)) setRefreshCookie(res, refreshToken);
}

function publicAuth(req: Request, result: { accessToken: string; refreshToken: string; user: unknown }) {
  if (!isTrustedWebClient(req)) return result;
  return { accessToken: result.accessToken, user: result.user };
}

function requireAccessTokenExpiry(req: Request): Date {
  if (!req.accessTokenExpiresAt) {
    throw new AppError(401, 'Unauthorized', 'Invalid token');
  }
  return req.accessTokenExpiresAt;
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
