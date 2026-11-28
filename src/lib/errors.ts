/**
 * Application error types with safe, user-facing messages.
 * Never expose stack traces or DB internals to clients.
 */

export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields?: Record<string, string>;

  constructor(
    message: string,
    options: {
      code?: string;
      status?: number;
      fields?: Record<string, string>;
    } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = options.code ?? 'APP_ERROR';
    this.status = options.status ?? 400;
    this.fields = options.fields;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, fields: Record<string, string>) {
    super(message, { code: 'VALIDATION_ERROR', status: 400, fields });
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found.') {
    super(message, { code: 'NOT_FOUND', status: 404 });
    this.name = 'NotFoundError';
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'You must be signed in.') {
    super(message, { code: 'UNAUTHORIZED', status: 401 });
    this.name = 'UnauthorizedError';
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, { code: 'CONFLICT', status: 409 });
    this.name = 'ConflictError';
  }
}

/** Convert any thrown value into a safe message for the client. */
export function toSafeMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  return 'Something went wrong. Please try again.';
}
