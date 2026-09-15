/**
 * Validation rules and platform constants. Both the API (class-validator DTOs) and the
 * clients (form validation) import these so the rules are defined exactly once.
 */

export const API_PREFIX = 'api';
export const API_VERSION = '1';
export const API_BASE_PATH = `/${API_PREFIX}/v${API_VERSION}`;

/** R02.1 — min 8 chars, at least one uppercase letter and one number. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*\d).+$/;
export const PASSWORD_RULE_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter and a number.';

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
/** Letters, numbers and underscores; must start with a letter. Case-insensitively unique. */
export const USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
export const USERNAME_RULE_MESSAGE =
  'Username must be 3–20 characters, start with a letter, and use only letters, numbers or underscores.';

export const DISPLAY_NAME_MAX_LENGTH = 40;
/** R02.7 */
export const BIO_MAX_LENGTH = 200;

/** R02.1 — date of birth is required; players must be adults for paid competitions. */
export const MINIMUM_AGE_YEARS = 18;

/** R02.8 */
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const AVATAR_SIZES = { full: 256, thumb: 64 } as const;

/** R02.2 / R02.3 / R02.4 / R02.5 — token lifetimes. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
export const EMAIL_VERIFICATION_TTL_SECONDS = 24 * 60 * 60;
export const PASSWORD_RESET_TTL_SECONDS = 60 * 60;

/** httpOnly cookies used by the web client (R02.3). Mobile uses Bearer tokens instead. */
export const ACCESS_COOKIE_NAME = 'club_access';
export const REFRESH_COOKIE_NAME = 'club_refresh';

/** R02.10 — auth rate limits. */
export const AUTH_RATE_LIMITS = {
  loginMaxFailures: 5,
  loginWindowSeconds: 15 * 60,
  loginLockoutSeconds: 30 * 60,
  registrationMaxPerHourPerIp: 3,
  passwordResetMaxPerHourPerEmail: 3,
} as const;

/** R16.5 — global default; overridable by env. */
export const GLOBAL_RATE_LIMIT_PER_MINUTE = 100;

/** R03.1 — provisioned at launch; schema allows more. */
export const CLUB_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') as readonly string[];
export const INITIAL_CLUB_COUNT = CLUB_LETTERS.length;

/** R03.3 / R04.1 — defaults; the live values are admin-configurable platform settings. */
export const DEFAULT_ROSTER_CAPACITY = 10;
export const DEFAULT_MIN_ROSTER_TO_START = 10;

/** Platform settings keys (stored in `platform_settings`). */
export const PLATFORM_SETTING_KEYS = {
  rosterCapacity: 'roster.capacity',
  minRosterToStart: 'roster.min_to_start',
  platformFeePercent: 'finance.platform_fee_percent',
  defaultCurrency: 'finance.default_currency',
  readinessTimeoutSeconds: 'room.readiness_timeout_seconds',
  reconnectGraceSeconds: 'room.reconnect_grace_seconds',
} as const;

export const DEFAULT_CURRENCY = 'USD';

/** ISO 3166-1 alpha-2 country code pattern. */
export const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;

export const PAGINATION = {
  defaultLimit: 25,
  maxLimit: 100,
} as const;
