import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../utils/app-error.js';
import { authenticate } from '../../middleware/authenticate.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { forgotPasswordSchema, loginSchema, refreshSchema, registerSchema, resetPasswordSchema, updateUserSchema, validateBody } from './auth.validation.js';
import { jwtService } from './jwt.service.js';
import { passwordResetRepository } from './password-reset.repository.js';
import { refreshTokenRepository } from './refresh-token.repository.js';
import { userRepository } from './user.repository.js';

const authService = new AuthService(userRepository, refreshTokenRepository, passwordResetRepository, jwtService);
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

authRouter.post('/register', validateBody(registerSchema), authController.register);
authRouter.post('/login', validateBody(loginSchema), authController.login);
authRouter.post('/refresh', validateBody(refreshSchema), authController.refresh);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.post('/forgot-password', validateBody(forgotPasswordSchema), authController.forgotPassword);
authRouter.post('/reset-password', validateBody(resetPasswordSchema), authController.resetPassword);
authRouter.get('/me', authenticate, authController.me);
authRouter.patch('/me', authenticate, validateBody(updateUserSchema), authController.updateMe);
authRouter.post('/me/photo', authenticate, photoUpload, authController.setPhoto);
authRouter.get('/me/photo', authenticate, authController.photo);
authRouter.delete('/me', authenticate, authController.deleteMe);
