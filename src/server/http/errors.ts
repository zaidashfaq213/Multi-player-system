/**
 * Typed HTTP errors with stable machine-readable codes. Clients branch on `code`, never on
 * the human message. Anything thrown that is not an ApiError becomes a 500.
 */
export const ErrorCode = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  RATE_LIMITED: 'RATE_LIMITED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INTERNAL: 'INTERNAL_ERROR',
  METHOD_NOT_ALLOWED: 'METHOD_NOT_ALLOWED',

  AUTH_REQUIRED: 'AUTH_REQUIRED',
  AUTH_INVALID_CREDENTIALS: 'AUTH_INVALID_CREDENTIALS',
  AUTH_LOCKED_OUT: 'AUTH_LOCKED_OUT',
  AUTH_TOKEN_INVALID: 'AUTH_TOKEN_INVALID',
  AUTH_TOKEN_EXPIRED: 'AUTH_TOKEN_EXPIRED',
  AUTH_SESSION_REVOKED: 'AUTH_SESSION_REVOKED',
  AUTH_REFRESH_REUSE_DETECTED: 'AUTH_REFRESH_REUSE_DETECTED',
  AUTH_EMAIL_NOT_VERIFIED: 'AUTH_EMAIL_NOT_VERIFIED',
  AUTH_EMAIL_ALREADY_VERIFIED: 'AUTH_EMAIL_ALREADY_VERIFIED',
  AUTH_FORBIDDEN_ROLE: 'AUTH_FORBIDDEN_ROLE',
  AUTH_ACCOUNT_SUSPENDED: 'AUTH_ACCOUNT_SUSPENDED',
  AUTH_ACCOUNT_BANNED: 'AUTH_ACCOUNT_BANNED',
  AUTH_PASSWORD_INCORRECT: 'AUTH_PASSWORD_INCORRECT',

  USER_EMAIL_TAKEN: 'USER_EMAIL_TAKEN',
  USER_USERNAME_TAKEN: 'USER_USERNAME_TAKEN',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',

  WALLET_INSUFFICIENT_FUNDS: 'WALLET_INSUFFICIENT_FUNDS',
  WALLET_FROZEN: 'WALLET_FROZEN',

  CLUB_NOT_FOUND: 'CLUB_NOT_FOUND',
  CLUB_FULL: 'CLUB_FULL',
  CLUB_INACTIVE: 'CLUB_INACTIVE',
  CLUB_NOT_CAPTAIN: 'CLUB_NOT_CAPTAIN',

  COMPETITION_NOT_FOUND: 'COMPETITION_NOT_FOUND',
  COMPETITION_ENTRY_CLOSED: 'COMPETITION_ENTRY_CLOSED',
  COMPETITION_ROSTER_LOCKED: 'COMPETITION_ROSTER_LOCKED',
  COMPETITION_ALREADY_ENTERED: 'COMPETITION_ALREADY_ENTERED',
  COMPETITION_NOT_ENTERED: 'COMPETITION_NOT_ENTERED',
  COMPETITION_INVALID_TRANSITION: 'COMPETITION_INVALID_TRANSITION',
  COMPETITION_NOT_READY: 'COMPETITION_NOT_READY',
  COMPETITION_LOCKED_FIELD: 'COMPETITION_LOCKED_FIELD',
  FIXTURE_NOT_FOUND: 'FIXTURE_NOT_FOUND',
  FIXTURE_NOT_EDITABLE: 'FIXTURE_NOT_EDITABLE',

  UPLOAD_INVALID_TYPE: 'UPLOAD_INVALID_TYPE',
  UPLOAD_TOO_LARGE: 'UPLOAD_TOO_LARGE',
  UPLOAD_INVALID_IMAGE: 'UPLOAD_INVALID_IMAGE',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCodeValue,
    message: string,
    readonly details?: Record<string, string[]>,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static badRequest(code: ErrorCodeValue, message: string, details?: Record<string, string[]>) {
    return new ApiError(400, code, message, details);
  }
  static unauthorized(code: ErrorCodeValue, message: string) {
    return new ApiError(401, code, message);
  }
  static forbidden(code: ErrorCodeValue, message: string) {
    return new ApiError(403, code, message);
  }
  static notFound(code: ErrorCodeValue, message: string) {
    return new ApiError(404, code, message);
  }
  static conflict(code: ErrorCodeValue, message: string) {
    return new ApiError(409, code, message);
  }
  static tooLarge(code: ErrorCodeValue, message: string) {
    return new ApiError(413, code, message);
  }
  static tooMany(message: string, retryAfterSeconds: number) {
    return new ApiError(429, ErrorCode.RATE_LIMITED, message, undefined, {
      'Retry-After': String(Math.max(1, retryAfterSeconds)),
    });
  }
}
