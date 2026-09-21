import type {
  CompetitionFormat,
  CompetitionStatus,
  CompetitionType,
  DeviceType,
  GameMode,
  LedgerTransactionStatus,
  LedgerTransactionType,
  MatchStatus,
  RosterRole,
  UserRole,
  UserStatus,
  WalletStatus,
} from './enums';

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

// ------------------------------------------------------------------ Milestone 2: clubs, competitions, wallet

export interface MoneyAmount {
  /** Minor units (cents). */
  minor: string;
  currency: string;
}

export interface ClubCaptainSummary {
  id: string;
  username: string;
  displayName: string;
  avatarThumbUrl: string | null;
}

/** R03.4 — list entry with the *current* competition's context. */
export interface ClubListItem extends ClubSummary {
  captain: ClubCaptainSummary | null;
  seatsFilled: number;
  seatCapacity: number;
  position: number | null;
  points: number;
  played: number;
  isChampion: boolean;
  /** Name of the competition the seat/points columns refer to (null when none is open/active). */
  contextCompetition: { id: string; slug: string; name: string; status: CompetitionStatus } | null;
}

export interface RosterSlot {
  slot: number;
  member: {
    userId: string;
    username: string;
    displayName: string;
    avatarThumbUrl: string | null;
    /** Only present for Platform Admins (R04.2). */
    email?: string;
    role: RosterRole;
    joinedAt: string;
    stats: UserStats;
  } | null;
}

export interface ClubHonour {
  competitionId: string;
  competitionName: string;
  competitionSlug: string;
  completedAt: string;
  position: number | null;
  isChampion: boolean;
  points: number;
}

/** R03.5 */
export interface ClubDetail extends ClubListItem {
  roster: RosterSlot[];
  rosterLocked: boolean;
  history: ClubHonour[];
  allTimeWins: number;
  allTimeChampionships: number;
}

export interface FeeBreakdown {
  entryFee: MoneyAmount;
  platformFeeBps: number;
  /** Share of each entry fee retained by the platform, in minor units. */
  platformFeePerEntry: MoneyAmount;
  /** Share of each entry fee that goes to the prize pool. */
  poolContributionPerEntry: MoneyAmount;
  /** Guaranteed base pool set by the admin. */
  basePrizePool: MoneyAmount;
  /** Base + pool contributions collected so far. */
  currentPrizePool: MoneyAmount;
  /** Base + contributions if every seat fills. */
  maxPrizePool: MoneyAmount;
  entriesSoFar: number;
  seatsTotal: number;
}

export interface CompetitionListItem {
  id: string;
  slug: string;
  name: string;
  type: CompetitionType;
  format: CompetitionFormat;
  status: CompetitionStatus;
  gameMode: GameMode;
  currency: string;
  entryFee: MoneyAmount;
  prizePool: MoneyAmount;
  rosterCapacity: number;
  clubsParticipating: number;
  seatsFilled: number;
  seatsTotal: number;
  roundCount: number;
  entryOpensAt: string | null;
  entryDeadlineAt: string | null;
  rosterLockAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  rosterLocked: boolean;
  entryOpen: boolean;
  winnerClub: ClubSummary | null;
  createdAt: string;
}

export interface StandingRow {
  position: number | null;
  club: ClubSummary;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoreFor: number;
  scoreAgainst: number;
  points: number;
  form: string;
  seatsFilled: number;
  isParticipating: boolean;
  isChampion: boolean;
  eliminatedInRound: number | null;
}

export interface FixtureItem {
  id: string;
  round: number;
  sequence: number;
  status: MatchStatus;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  homeClub: ClubSummary;
  /** Null = bye (round robin) or opponent not yet known (knockout). */
  awayClub: ClubSummary | null;
  homeScore: number;
  awayScore: number;
  winnerClubId: string | null;
}

export interface MyEntry {
  membershipId: string;
  club: ClubSummary;
  role: RosterRole;
  joinedAt: string;
  entryTransactionRef: string | null;
  canLeave: boolean;
}

/** R05.2 / R05.3 — everything a player sees before entering. */
export interface CompetitionDetail extends CompetitionListItem {
  description: string | null;
  rules: string | null;
  platformFeeBps: number;
  minRosterToStart: number;
  legs: number;
  tieBreakRules: string[];
  fees: FeeBreakdown;
  standings: StandingRow[];
  fixtures: FixtureItem[];
  myEntry: MyEntry | null;
  clubs: Array<ClubSummary & { seatsFilled: number; isParticipating: boolean }>;
}

export interface WalletTransactionItem {
  id: string;
  reference: string;
  type: LedgerTransactionType;
  status: LedgerTransactionStatus;
  /** Signed from the wallet's perspective: "+500" credit, "-1000" debit. */
  signedAmountMinor: string;
  currency: string;
  description: string | null;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: string;
}

/** R09.5 (basic version delivered with M2 so entries can be tested end-to-end). */
export interface WalletSummary {
  currency: string;
  status: WalletStatus;
  balance: MoneyAmount;
  totalCredits: MoneyAmount;
  totalDebits: MoneyAmount;
  recent: WalletTransactionItem[];
}

export interface JoinCompetitionResponse {
  entry: MyEntry;
  transaction: WalletTransactionItem | null;
  wallet: WalletSummary | null;
}
