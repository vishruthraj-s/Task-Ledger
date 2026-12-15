import type { NextFunction, Request, Response } from 'express';
import type { MeResponse, UserRole } from '../../src/types/api.ts';
import { ForbiddenException, UnauthorizedException } from '../exceptions/AppExceptions.ts';
import type { JwtTokenService } from '../services/JwtTokenService.ts';

declare global {
  namespace Express {
    interface Request {
      user?: MeResponse;
    }
  }
}

export function createAuthenticateMiddleware(jwtService: JwtTokenService) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedException('Missing or invalid Authorization Bearer token.'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedException('Bearer token is empty.'));
      return;
    }

    try {
      req.user = jwtService.verifyToken(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(role: UserRole) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedException());
      return;
    }
    if (req.user.role !== role) {
      next(new ForbiddenException(`This action requires the '${role}' role.`));
      return;
    }
    next();
  };
}
