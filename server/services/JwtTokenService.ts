import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { MeResponse, UserRole } from '../../src/types/api.ts';
import type { UserRow } from '../mappings/todoMappings.ts';
import { UnauthorizedException } from '../exceptions/AppExceptions.ts';

const JWT_ISSUER = 'TaskLedgerApi';
const JWT_AUDIENCE = 'TaskLedgerUsers';
const EXPIRES_IN_SECONDS = 60 * 60; // 60 minutes

// Process-scoped fallback key when JWT_SECRET is not provided in environment
const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 32 ? configured : runtimeFallbackSecret;
}

interface JwtPayloadShape {
  sub: string;
  email: string;
  jti: string;
  name: string;
  role: UserRole;
  iss?: string;
  aud?: string;
  exp?: number;
}

export class JwtTokenService {
  createToken(user: UserRow): { token: string; expiresAt: string } {
    const expiresAt = new Date(Date.now() + EXPIRES_IN_SECONDS * 1000).toISOString();
    const payload: JwtPayloadShape = {
      sub: String(user.Id),
      email: user.Email,
      jti: crypto.randomUUID(),
      name: user.FullName,
      role: user.Role,
    };

    const token = jwt.sign(payload, getSigningSecret(), {
      algorithm: 'HS256',
      expiresIn: EXPIRES_IN_SECONDS,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });

    return { token, expiresAt };
  }

  verifyToken(token: string): MeResponse {
    try {
      const decoded = jwt.verify(token, getSigningSecret(), {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      }) as JwtPayloadShape;

      const id = Number(decoded.sub);
      if (!Number.isInteger(id) || id <= 0) {
        throw new UnauthorizedException('Token subject claim is invalid.');
      }

      const role: UserRole = decoded.role === 'Admin' ? 'Admin' : 'User';
      return {
        id,
        email: decoded.email,
        name: decoded.name,
        role,
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired authentication token.');
    }
  }
}
