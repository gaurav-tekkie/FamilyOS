import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

type TokenKind = 'access' | 'refresh';

export type VerifiedToken = {
  userId: string;
  tokenId: string;
  sessionEpoch: number;
  expiresAt: Date;
};

export type IssuedToken = {
  token: string;
  expiresAt: Date;
};

export class JwtService {
  constructor(
    private readonly secret: string,
    private readonly accessTtlSeconds: number,
    private readonly refreshTtlSeconds: number,
  ) {}

  generateAccessToken(userId: string, sessionEpoch: number): string {
    return this.sign(userId, 'access', this.accessTtlSeconds, sessionEpoch);
  }

  generateRefreshToken(userId: string, sessionEpoch: number): IssuedToken {
    const token = this.sign(userId, 'refresh', this.refreshTtlSeconds, sessionEpoch);
    return { token, expiresAt: this.verify(token, 'refresh').expiresAt };
  }

  verifyAccessToken(token: string): VerifiedToken {
    return this.verify(token, 'access');
  }

  verifyRefreshToken(token: string): VerifiedToken {
    return this.verify(token, 'refresh');
  }

  private sign(userId: string, kind: TokenKind, expiresIn: number, sessionEpoch: number): string {
    return jwt.sign({ typ: kind, ver: sessionEpoch }, this.secret, {
      subject: userId,
      jwtid: randomUUID(),
      expiresIn,
    });
  }

  private verify(token: string, kind: TokenKind): VerifiedToken {
    const payload = jwt.verify(token, this.secret);
    if (typeof payload === 'string' || payload.typ !== kind || !payload.sub || !payload.jti) {
      throw new Error('Invalid token');
    }
    if (typeof payload.exp !== 'number') {
      throw new Error('Invalid token');
    }
    const sessionEpoch = typeof payload.ver === 'number' ? payload.ver : 0;
    return { userId: payload.sub, tokenId: payload.jti, sessionEpoch, expiresAt: new Date(payload.exp * 1000) };
  }
}

export const jwtService = new JwtService(env.jwtSecret, env.jwtAccessTtlSeconds, env.jwtRefreshTtlSeconds);
