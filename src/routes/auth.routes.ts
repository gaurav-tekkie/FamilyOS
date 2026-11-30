import { Router } from 'express';
import { AuthController } from '../controller/auth.controller.js';
import { refreshTokenRepository } from '../repository/refresh-token.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { jwtService } from '../security/jwt.service.js';
import { AuthService } from '../service/auth.service.js';
import { loginSchema, refreshSchema, registerSchema, updateUserSchema, validateBody } from '../validation/auth.validation.js';

const authService = new AuthService(userRepository, refreshTokenRepository, jwtService);
const authController = new AuthController(authService);

export const authRouter = Router();

authRouter.post('/register', validateBody(registerSchema), authController.register);
authRouter.post('/login', validateBody(loginSchema), authController.login);
authRouter.post('/refresh', validateBody(refreshSchema), authController.refresh);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.get('/me', authenticate, authController.me);
authRouter.patch('/me', authenticate, validateBody(updateUserSchema), authController.updateMe);
