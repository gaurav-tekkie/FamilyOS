import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../exception/app-error.js';
import { userRepository } from '../repository/user.repository.js';
import { jwtService } from './jwt.service.js';

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    next(new AppError(401, 'Unauthorized', 'Missing bearer token'));
    return;
  }

  try {
    const verified = jwtService.verifyAccessToken(header.slice('Bearer '.length));
    const user = await userRepository.findActiveById(verified.userId);
    if (!user) {
      next(new AppError(401, 'Unauthorized', 'Invalid token'));
      return;
    }
    req.userId = user.id;
    req.accessTokenId = verified.tokenId;
    next();
  } catch {
    next(new AppError(401, 'Unauthorized', 'Invalid token'));
  }
}
