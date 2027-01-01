import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../utils/app-error.js';
import { authenticate } from '../../middleware/authenticate.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import {
  deviceLoginDisableSchema,
  deviceLoginEnableSchema,
  deviceLoginSchema,
  emailChangeSchema,
  emailVerifySchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  registerOtpSchema,
  registerSchema,
  resetPasswordSchema,
  updateUserSchema,
  validateBody,
} from './auth.validation.js';
import { emailVerificationRepository } from './email-verification.repository.js';
import { deviceLoginRepository } from './device-login.repository.js';
import { jwtService } from './jwt.service.js';
import { passwordResetRepository } from './password-reset.repository.js';
import { refreshTokenRepository } from './refresh-token.repository.js';
import { registerOtpRepository } from './register-otp.repository.js';
import { revokedAccessRepository } from './revoked-access.repository.js';
import { userRepository } from './user.repository.js';

const authService = new AuthService(
  userRepository,
  refreshTokenRepository,
  passwordResetRepository,
  jwtService,
  registerOtpRepository,
  deviceLoginRepository,
  revokedAccessRepository,
  emailVerificationRepository,
);
const authController = new AuthController(authService);

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

function photoUpload(req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) {
  upload.single('file')(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(new AppError(400, 'Bad Request', error.code === 'LIMIT_FILE_SIZE' ? 'Photo must be 5 MB or smaller' : error.message));
      return;
    }
    next(error);
  });
}

export const authRouter = Router();

// Registration OTP route is ready. It returns 404 until REGISTER_OTP_ENABLED=true.
authRouter.post('/register/otp', rateLimit('register-otp', 5, 15 * 60 * 1000), validateBody(registerOtpSchema), authController.requestRegisterOtp);
authRouter.post('/register', rateLimit('register', 5, 15 * 60 * 1000), validateBody(registerSchema), authController.register);
authRouter.post('/login', rateLimit('login', 10, 15 * 60 * 1000), validateBody(loginSchema), authController.login);
authRouter.post('/refresh', rateLimit('refresh', 30, 15 * 60 * 1000), validateBody(refreshSchema), authController.refresh);
authRouter.post('/device-login', rateLimit('device-login', 10, 15 * 60 * 1000), validateBody(deviceLoginSchema), authController.deviceLogin);
authRouter.post('/device-login/enable', authenticate, validateBody(deviceLoginEnableSchema), authController.enableDeviceLogin);
authRouter.post('/device-login/disable', authenticate, validateBody(deviceLoginDisableSchema), authController.disableDeviceLogin);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.post('/forgot-password', rateLimit('forgot-password', 5, 15 * 60 * 1000), validateBody(forgotPasswordSchema), authController.forgotPassword);
authRouter.post('/reset-password', rateLimit('reset-password', 10, 15 * 60 * 1000), validateBody(resetPasswordSchema), authController.resetPassword);
authRouter.get('/me', authenticate, authController.me);
authRouter.patch('/me', authenticate, validateBody(updateUserSchema), authController.updateMe);
authRouter.post('/email/resend', authenticate, rateLimit('email-verify-resend', 5, 15 * 60 * 1000), authController.requestEmailVerification);
authRouter.post('/email/verify', authenticate, rateLimit('email-verify', 10, 15 * 60 * 1000), validateBody(emailVerifySchema), authController.verifyEmail);
authRouter.post('/email/change', authenticate, rateLimit('email-change', 5, 15 * 60 * 1000), validateBody(emailChangeSchema), authController.changeEmail);
authRouter.post('/me/photo', authenticate, rateLimit('upload', 30, 15 * 60 * 1000), photoUpload, authController.setPhoto);
authRouter.get('/me/photo', authenticate, authController.photo);
authRouter.delete('/me/photo', authenticate, authController.deletePhoto);
authRouter.delete('/me', authenticate, authController.deleteMe);
