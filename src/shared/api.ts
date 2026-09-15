import type { DeviceType, UserRole, UserStatus } from './enums';

/**
 * API response contracts. These describe exactly what the NestJS API returns so the web
 * and mobile clients can be typed against them without duplicating shapes.
 */

/** Standard error envelope produced by the global exception filter. */
export interface ApiErrorResponse {
  statusCode: number;
  /** Stable machine-readable code, e.g. `AUTH_INVALID_CREDENTIALS`. */
  code: string;
  message: string;
  /** Field-level validation errors (class-validator), when applicable. */
  details?: Record<string, string[]>;
  requestId: string;
  timestamp: string;
  path: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface UserStats {
  matchesPlayed: number;
  wins: number;
  totalPoints: number;
}

export interface CurrentClubSummary {
  clubId: string;
  letter: string;
  name: string;
  competitionId: string;
  competitionName: string;
}

/** Public profile shape (R02.7). Email is only present on the owner's own profile or for admins. */
export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  avatarUrl: string | null;
  avatarThumbUrl: string | null;
  bio: string | null;
  country: string | null;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  currentClub: CurrentClubSummary | null;
  stats: UserStats;
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number;
  tokenType: 'Bearer';
}

export interface AuthResponse extends AuthTokens {
  user: UserProfile;
}

export interface RegisterResponse {
  user: UserProfile;
  /** True when a verification email has been dispatched. */
  verificationEmailSent: boolean;
}

/** R02.11 */
export interface SessionInfo {
  id: string;
  deviceType: DeviceType;
  deviceLabel: string;
  ipAddress: string | null;
  location: string | null;
  createdAt: string;
  lastActiveAt: string;
  /** True for the session that made the request. */
  current: boolean;
}

export interface MessageResponse {
  message: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  version: string;
  checks: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
  };
}

export interface ClubSummary {
  id: string;
  letter: string;
  name: string;
  description: string | null;
  badgeColor: string;
}
