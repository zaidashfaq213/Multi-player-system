import { z } from 'zod';
import { CompetitionFormat, CompetitionStatus, CompetitionType, GameMode } from '../enums';

const uuid = z.uuid();
const money = z.coerce.number().int().min(0).max(1_000_000_000);
const isoDate = z.iso.datetime({ offset: true });

export const TIE_BREAK_RULES = [
  'total_points',
  'head_to_head',
  'highest_individual',
  'alphabetical',
] as const;
export type TieBreakRule = (typeof TIE_BREAK_RULES)[number];

const competitionFields = z.object({
  name: z.string().trim().min(3).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'Use lowercase letters, numbers and hyphens.' })
    .max(100)
    .optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  rules: z.string().trim().max(20_000).nullable().optional(),
  type: z.enum(CompetitionType).default(CompetitionType.MAIN_CHAMPIONSHIP),
  format: z.enum(CompetitionFormat).default(CompetitionFormat.ROUND_ROBIN),
  gameMode: z.enum(GameMode).default(GameMode.KNOWLEDGE_BATTLE),
  currency: z.string().length(3).toUpperCase().default('USD'),
  /** Minor units per player. 0 = free (practice). */
  entryFeeMinor: money.default(0),
  /** Basis points, 0–10000. */
  platformFeeBps: z.coerce.number().int().min(0).max(10_000).default(1000),
  /** Guaranteed base prize pool in minor units. */
  prizePoolMinor: money.default(0),
  rosterCapacity: z.coerce.number().int().min(1).max(100).optional(),
  minRosterToStart: z.coerce.number().int().min(1).max(100).optional(),
  maxClubs: z.coerce.number().int().min(2).max(256).nullable().optional(),
  roundCount: z.coerce.number().int().min(1).max(64).optional(),
  roundIntervalMinutes: z.coerce
    .number()
    .int()
    .min(1)
    .max(60 * 24 * 30)
    .default(1440),
  legs: z.coerce.number().int().min(1).max(2).default(1),
  knockoutSeeding: z.enum(['alphabetical', 'random']).default('alphabetical'),
  allowPartialRosters: z.boolean().default(false),
  entryOpensAt: isoDate.nullable().optional(),
  entryDeadlineAt: isoDate.nullable().optional(),
  rosterLockAt: isoDate.nullable().optional(),
  startsAt: isoDate.nullable().optional(),
  endsAt: isoDate.nullable().optional(),
  tieBreakRules: z
    .array(z.enum(TIE_BREAK_RULES))
    .min(1)
    .default(['total_points', 'head_to_head', 'highest_individual']),
  gameSettings: z.record(z.string(), z.unknown()).default({}),
});

type CompetitionFields = Partial<z.infer<typeof competitionFields>>;

/** Cross-field date/fee sanity shared by create and update. */
function refineCompetition(c: CompetitionFields, ctx: z.RefinementCtx) {
  if (c.minRosterToStart && c.rosterCapacity && c.minRosterToStart > c.rosterCapacity) {
    ctx.addIssue({
      code: 'custom',
      path: ['minRosterToStart'],
      message: 'cannot exceed roster capacity',
    });
  }
  const t = (v?: string | null) => (v ? Date.parse(v) : null);
  const open = t(c.entryOpensAt),
    deadline = t(c.entryDeadlineAt),
    lock = t(c.rosterLockAt),
    start = t(c.startsAt),
    end = t(c.endsAt);
  if (open && deadline && deadline < open)
    ctx.addIssue({
      code: 'custom',
      path: ['entryDeadlineAt'],
      message: 'must be after entry opens',
    });
  if (deadline && lock && lock < deadline)
    ctx.addIssue({
      code: 'custom',
      path: ['rosterLockAt'],
      message: 'must be at or after the entry deadline',
    });
  if (lock && start && start < lock)
    ctx.addIssue({
      code: 'custom',
      path: ['startsAt'],
      message: 'must be at or after roster lock',
    });
  if (start && end && end < start)
    ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'must be after the start' });
  if (c.type === CompetitionType.PRACTICE && (c.entryFeeMinor ?? 0) > 0)
    ctx.addIssue({
      code: 'custom',
      path: ['entryFeeMinor'],
      message: 'practice competitions are always free',
    });
}

/** R05.2 / R12.1 — admin creates a competition (Draft). */
export const createCompetitionSchema = competitionFields.superRefine(refineCompetition);
export type CreateCompetitionInput = z.infer<typeof createCompetitionSchema>;

/** R12.2 — editable while Draft/Open; the service further restricts fields once entries exist. */
export const updateCompetitionSchema = competitionFields
  .partial()
  .superRefine(refineCompetition)
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update.' });
export type UpdateCompetitionInput = z.infer<typeof updateCompetitionSchema>;

/** R05.5 */
export const transitionCompetitionSchema = z.object({
  to: z.enum([
    CompetitionStatus.OPEN,
    CompetitionStatus.ACTIVE,
    CompetitionStatus.COMPLETED,
    CompetitionStatus.VOIDED,
  ]),
  reason: z.string().trim().min(3).max(500),
  /** Only meaningful for → active: lock in clubs below the minimum roster (R04.1). */
  allowPartialRosters: z.boolean().optional(),
});
export type TransitionCompetitionInput = z.infer<typeof transitionCompetitionSchema>;

export const competitionListQuerySchema = z.object({
  status: z.enum(CompetitionStatus).optional(),
  type: z.enum(CompetitionType).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

/** R03.6 */
export const joinCompetitionSchema = z.object({
  clubId: uuid,
  /** R09.4 — clients may supply their own key so a retried request cannot double-charge. */
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export const leaveCompetitionSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

/** R04.3 */
export const transferPlayerSchema = z.object({
  userId: uuid,
  toClubId: uuid,
  reason: z.string().trim().min(3).max(500),
});

/** R05.4 — manual fixture adjustment before the round starts. */
export const updateFixtureSchema = z
  .object({
    scheduledAt: isoDate.nullable().optional(),
    homeClubId: uuid.optional(),
    awayClubId: uuid.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update.' });

export const fixturesQuerySchema = z.object({
  round: z.coerce.number().int().min(1).optional(),
});

export const clubListQuerySchema = z.object({
  availableOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'string' ? ['true', '1'].includes(v) : v))
    .default(false),
  competitionId: uuid.optional(),
});

/** R12.6 — admin club config; captains may only change `description`. */
export const updateClubSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    badgeColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, { error: 'Use a hex colour like #E8A33C.' })
      .optional(),
    captainId: uuid.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update.' });
export type UpdateClubInput = z.infer<typeof updateClubSchema>;

export const createClubSchema = z.object({
  letter: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,4}$/),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(1000).nullable().optional(),
  badgeColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

export const captainRemoveMemberSchema = z.object({
  competitionId: uuid,
  reason: z.string().trim().min(3).max(300),
});

/** Admin manual wallet movement (testing paid competitions before the payment gateway lands). */
export const walletAdjustSchema = z.object({
  /** Positive credits the wallet, negative debits it. Minor units. */
  amountMinor: z.coerce
    .number()
    .int()
    .min(-100_000_000)
    .max(100_000_000)
    .refine((v) => v !== 0, { error: 'must not be zero' }),
  reason: z.string().trim().min(3).max(500),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export const walletHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const platformSettingsSchema = z.object({
  rosterCapacity: z.coerce.number().int().min(1).max(100).optional(),
  minRosterToStart: z.coerce.number().int().min(1).max(100).optional(),
  platformFeePercent: z.coerce.number().min(0).max(100).optional(),
});
