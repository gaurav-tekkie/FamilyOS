import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

type TokenKind = 'access' | 'refresh';

export type VerifiedToken = {
  userId: string;
  tokenId: string;
  expiresAt: Date;
};

export type IssuedToken = {
  token: string;
  expiresAt: Date;
};

export class JwtService {
  private readonly revokedAccessTokens = new Set<string>();

  constructor(
    private readonly secret: string,
    private readonly accessTtlSeconds: number,
    private readonly refreshTtlSeconds: number,
  ) {}

  generateAccessToken(userId: string): string {
    return this.sign(userId, 'access', this.accessTtlSeconds);
  }

  generateRefreshToken(userId: string): IssuedToken {
    const token = this.sign(userId, 'refresh', this.refreshTtlSeconds);
    return { token, expiresAt: this.verify(token, 'refresh').expiresAt };
  }

  verifyAccessToken(token: string): VerifiedToken {
    const verified = this.verify(token, 'access');
    if (this.revokedAccessTokens.has(verified.tokenId)) {
      throw new Error('Token revoked');
    }
    return verified;
  }

  verifyRefreshToken(token: string): VerifiedToken {
    return this.verify(token, 'refresh');
  }

  revokeAccessToken(tokenId: string): void {
    this.revokedAccessTokens.add(tokenId);
  }

  private sign(userId: string, kind: TokenKind, expiresIn: number): string {
    return jwt.sign({ typ: kind }, this.secret, {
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
    return { userId: payload.sub, tokenId: payload.jti, expiresAt: new Date(payload.exp * 1000) };
  }
}

export const jwtService = new JwtService(
  env.jwtSecret,
  env.jwtAccessTtlSeconds,
  env.jwtRefreshTtlSeconds,
);
