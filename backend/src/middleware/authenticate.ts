import type { NextFunction, Request, Response } from 'express';
import { jwtService } from '../modules/auth/jwt.service.js';
import { revokedAccessRepository } from '../modules/auth/revoked-access.repository.js';
import { userRepository } from '../modules/auth/user.repository.js';
import { AppError } from '../utils/app-error.js';

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    next(new AppError(401, 'Unauthorized', 'Missing bearer token'));
    return;
  }

  try {
    const verified = jwtService.verifyAccessToken(header.slice('Bearer '.length));
    const user = await userRepository.findActiveById(verified.userId);
    if (!user || user.sessionEpoch !== verified.sessionEpoch || await revokedAccessRepository.isRevoked(verified.tokenId)) {
      next(new AppError(401, 'Unauthorized', 'Invalid token'));
      return;
    }
    req.userId = user.id;
    req.accessTokenId = verified.tokenId;
    req.accessTokenExpiresAt = verified.expiresAt;
    next();
  } catch {
    next(new AppError(401, 'Unauthorized', 'Invalid token'));
  }
}
