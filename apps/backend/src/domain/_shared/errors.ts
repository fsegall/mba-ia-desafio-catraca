export abstract class AppError extends Error {
  abstract readonly code: string;
  abstract readonly status: number;
}

export class UnexpectedAppError extends AppError {
  readonly code = "unexpected";
  readonly status = 500;

  constructor(message: string) {
    super(message);
  }
}

export class ConflictError extends AppError {
  readonly status = 409;

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class UnauthenticatedError extends AppError {
  readonly status = 401;

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ForbiddenError extends AppError {
  readonly status = 403;

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ValidationError extends AppError {
  readonly code = "VALIDATION_ERROR";
  readonly status = 422;

  constructor(message: string) {
    super(message);
  }
}

export class NotFoundError extends AppError {
  readonly status = 404;

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class UnprocessableEntityError extends AppError {
  readonly status = 422;

  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
