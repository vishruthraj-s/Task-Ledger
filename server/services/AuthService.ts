import type {
  AuthStatusResponse,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  UserDto,
} from '../../src/types/api.ts';
import { hashPassword, verifyPassword } from '../db/seed.ts';
import {
  ConflictException,
  UnauthorizedException,
  ValidationException,
} from '../exceptions/AppExceptions.ts';
import { toUserDto } from '../mappings/todoMappings.ts';
import type { UnitOfWork } from '../repositories/UnitOfWork.ts';
import type { JwtTokenService } from './JwtTokenService.ts';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class AuthService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly jwtService: JwtTokenService,
  ) {}

  getStatus(): AuthStatusResponse {
    return {
      hasAdmin: this.uow.users.countAdmins() > 0,
      userCount: this.uow.users.countAll(),
    };
  }

  register(input: Partial<RegisterRequest>): UserDto {
    const { fullName, email, password } = this.validateAccountInput(input);

    if (this.uow.users.existsByEmail(email)) {
      throw new ConflictException(`An account with email '${email}' is already registered.`);
    }

    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    const newId = this.uow.users.insert({
      fullName,
      email,
      passwordHash,
      role: 'User',
      createdAt,
    });

    const created = this.uow.users.findById(newId);
    if (!created) {
      throw new Error('Failed to retrieve newly created user.');
    }

    console.info('[AuthService] User registered', { UserId: newId, Role: 'User' });
    return toUserDto(created);
  }

  bootstrapAdmin(input: Partial<RegisterRequest>): LoginResponse {
    const { fullName, email, password } = this.validateAccountInput(input);

    return this.uow.runInTransaction(() => {
      if (this.uow.users.countAdmins() > 0) {
        throw new ConflictException('Workspace Admin account has already been configured.');
      }
      if (this.uow.users.existsByEmail(email)) {
        throw new ConflictException(`An account with email '${email}' is already registered.`);
      }

      const passwordHash = hashPassword(password);
      const createdAt = new Date().toISOString();
      const newId = this.uow.users.insert({
        fullName,
        email,
        passwordHash,
        role: 'Admin',
        createdAt,
      });

      const created = this.uow.users.findById(newId);
      if (!created) {
        throw new Error('Failed to retrieve newly created Admin user.');
      }

      const { token, expiresAt } = this.jwtService.createToken(created);
      console.info('[AuthService] Initial workspace Admin claimed', { UserId: newId });

      return {
        token,
        expiresAt,
        user: toUserDto(created),
      };
    });
  }

  login(input: Partial<LoginRequest>): LoginResponse {
    const errors: Record<string, string[]> = {};
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email) {
      errors.email = ['Email is required.'];
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = ['Email must be a valid email address.'];
    }

    if (!password) {
      errors.password = ['Password is required.'];
    }

    if (Object.keys(errors).length > 0) {
      throw new ValidationException(errors);
    }

    const user = this.uow.users.findByEmail(email);
    if (!user || !verifyPassword(password, user.PasswordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const { token, expiresAt } = this.jwtService.createToken(user);
    console.info('[AuthService] User authenticated', { UserId: user.Id, Role: user.Role });

    return {
      token,
      expiresAt,
      user: toUserDto(user),
    };
  }

  private validateAccountInput(input: Partial<RegisterRequest>): {
    fullName: string;
    email: string;
    password: string;
  } {
    const errors: Record<string, string[]> = {};
    const fullName = typeof input.fullName === 'string' ? input.fullName.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (fullName.length < 2 || fullName.length > 80) {
      errors.fullName = ['Full name must be between 2 and 80 characters.'];
    }

    if (!email) {
      errors.email = ['Email is required.'];
    } else if (email.length > 100 || !EMAIL_REGEX.test(email)) {
      errors.email = ['Please provide a valid email address (max 100 characters).'];
    }

    if (password.length < 8 || password.length > 128) {
      errors.password = ['Password must be between 8 and 128 characters.'];
    }

    if (Object.keys(errors).length > 0) {
      throw new ValidationException(errors);
    }

    return { fullName, email, password };
  }
}
