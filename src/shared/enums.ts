/**
 * Domain enums shared by the API, web and mobile clients.
 * Declared as `const` objects + literal unions (not TS `enum`s) so the values are directly
 * assignable to/from Prisma's generated string unions. They are persisted verbatim in
 * PostgreSQL enum columns — never rename a value without a migration.
 */

/** R02.9 — three roles. Escalation to PLATFORM_ADMIN is never possible via the API. */
export const UserRole = {
  PLAYER: 'player',
  CLUB_ADMIN: 'club_admin',
  PLATFORM_ADMIN: 'platform_admin',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const UserStatus = {
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  BANNED: 'banned',
} as const;
export type UserStatus = (typeof UserStatus)[keyof typeof UserStatus];

/** Session device classification derived from the User-Agent (R02.11). */
export const DeviceType = {
  DESKTOP: 'desktop',
  MOBILE: 'mobile',
  TABLET: 'tablet',
  BOT: 'bot',
  UNKNOWN: 'unknown',
} as const;
export type DeviceType = (typeof DeviceType)[keyof typeof DeviceType];

/** R05.1 */
export const CompetitionFormat = {
  ROUND_ROBIN: 'round_robin',
  KNOCKOUT: 'knockout',
} as const;
export type CompetitionFormat = (typeof CompetitionFormat)[keyof typeof CompetitionFormat];

/** R05.5 — Draft → Open → Active → Completed | Voided */
export const CompetitionStatus = {
  DRAFT: 'draft',
  OPEN: 'open',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  VOIDED: 'voided',
} as const;
export type CompetitionStatus = (typeof CompetitionStatus)[keyof typeof CompetitionStatus];

/** Client vision §6 — competition categories. Free practice never charges an entry fee. */
export const CompetitionType = {
  MAIN_CHAMPIONSHIP: 'main_championship',
  WEEKEND: 'weekend',
  SPECIAL_EVENT: 'special_event',
  PRACTICE: 'practice',
} as const;
export type CompetitionType = (typeof CompetitionType)[keyof typeof CompetitionType];

/** R07.6 — game mechanic is pluggable; the first mode is the Head-to-Head Knowledge Battle. */
export const GameMode = {
  KNOWLEDGE_BATTLE: 'knowledge_battle',
} as const;
export type GameMode = (typeof GameMode)[keyof typeof GameMode];

export const RosterRole = {
  CAPTAIN: 'captain',
  PLAYER: 'player',
} as const;
export type RosterRole = (typeof RosterRole)[keyof typeof RosterRole];

export const RosterMembershipStatus = {
  ACTIVE: 'active',
  LEFT: 'left',
  TRANSFERRED: 'transferred',
  REMOVED: 'removed',
} as const;
export type RosterMembershipStatus =
  (typeof RosterMembershipStatus)[keyof typeof RosterMembershipStatus];

export const MatchStatus = {
  SCHEDULED: 'scheduled',
  LIVE: 'live',
  COMPLETED: 'completed',
  VOIDED: 'voided',
  DISPUTED: 'disputed',
} as const;
export type MatchStatus = (typeof MatchStatus)[keyof typeof MatchStatus];

/** R06.3 */
export const RoomState = {
  WAITING: 'waiting',
  COUNTDOWN: 'countdown',
  ACTIVE: 'active',
  COMPLETED: 'completed',
} as const;
export type RoomState = (typeof RoomState)[keyof typeof RoomState];

/** R09.2 */
export const LedgerTransactionType = {
  DEPOSIT: 'deposit',
  WITHDRAWAL: 'withdrawal',
  ENTRY_FEE: 'entry_fee',
  PRIZE_CREDIT: 'prize_credit',
  REFUND: 'refund',
  VOID_REVERSAL: 'void_reversal',
  PLATFORM_FEE: 'platform_fee',
  ADJUSTMENT: 'adjustment',
} as const;
export type LedgerTransactionType =
  (typeof LedgerTransactionType)[keyof typeof LedgerTransactionType];

export const LedgerTransactionStatus = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  FAILED: 'failed',
  REVERSED: 'reversed',
} as const;
export type LedgerTransactionStatus =
  (typeof LedgerTransactionStatus)[keyof typeof LedgerTransactionStatus];

export const LedgerEntryDirection = {
  DEBIT: 'debit',
  CREDIT: 'credit',
} as const;
export type LedgerEntryDirection = (typeof LedgerEntryDirection)[keyof typeof LedgerEntryDirection];

/**
 * R09.1 — double-entry: every movement debits one account and credits another.
 * USER_WALLET: a player's balance. COMPETITION_POOL: escrow of collected entry fees.
 * PLATFORM_REVENUE: disclosed platform fees. EXTERNAL: money entering/leaving via a gateway.
 */
export const LedgerAccountType = {
  USER_WALLET: 'user_wallet',
  COMPETITION_POOL: 'competition_pool',
  PLATFORM_REVENUE: 'platform_revenue',
  EXTERNAL: 'external',
} as const;
export type LedgerAccountType = (typeof LedgerAccountType)[keyof typeof LedgerAccountType];

export const WalletStatus = {
  ACTIVE: 'active',
  FROZEN: 'frozen',
} as const;
export type WalletStatus = (typeof WalletStatus)[keyof typeof WalletStatus];

export const AuditActorType = {
  USER: 'user',
  ADMIN: 'admin',
  SYSTEM: 'system',
} as const;
export type AuditActorType = (typeof AuditActorType)[keyof typeof AuditActorType];

export const NotificationChannel = {
  IN_APP: 'in_app',
  EMAIL: 'email',
  PUSH: 'push',
} as const;
export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

export const NotificationType = {
  MATCH_STARTING: 'match_starting',
  ROOM_OPEN: 'room_open',
  ROUND_RESULT: 'round_result',
  PRIZE_CREDITED: 'prize_credited',
  ENTRY_CONFIRMED: 'entry_confirmed',
  COMPETITION_OPEN: 'competition_open',
  CLUB_NEARLY_FULL: 'club_nearly_full',
  SECURITY_ALERT: 'security_alert',
  ACCOUNT_ACTION: 'account_action',
  ANNOUNCEMENT: 'announcement',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];
