export class AppException extends Error {
  public readonly statusCode: number;
  public readonly title: string;
  public readonly errors?: Record<string, string[]>;

  constructor(
    statusCode: number,
    title: string,
    detail: string,
    errors?: Record<string, string[]>,
  ) {
    super(detail);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.title = title;
    this.errors = errors;
  }
}

export class BadRequestException extends AppException {
  constructor(detail: string, errors?: Record<string, string[]>) {
    super(400, 'Bad Request', detail, errors);
  }
}

export class ValidationException extends AppException {
  constructor(errors: Record<string, string[]>, detail = 'One or more validation errors occurred.') {
    super(400, 'One or more validation errors occurred.', detail, errors);
  }
}

export class UnauthorizedException extends AppException {
  constructor(detail = 'Authentication is required to access this resource.') {
    super(401, 'Unauthorized', detail);
  }
}

export class ForbiddenException extends AppException {
  constructor(detail = 'You do not have permission to perform this action.') {
    super(403, 'Forbidden', detail);
  }
}

export class NotFoundException extends AppException {
  constructor(detail: string) {
    super(404, 'Resource Not Found', detail);
  }
}

export class ConflictException extends AppException {
  constructor(detail: string) {
    super(409, 'Conflict', detail);
  }
}
