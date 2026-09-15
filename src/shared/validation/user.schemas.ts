import { z } from 'zod';
import {
  BIO_MAX_LENGTH,
  COUNTRY_CODE_PATTERN,
  DISPLAY_NAME_MAX_LENGTH,
  PAGINATION,
} from '../constants';
import { UserRole, UserStatus } from '../enums';

/** R02.7 — editable profile fields. */
export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX_LENGTH),
    bio: z.string().trim().max(BIO_MAX_LENGTH).nullable(),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(COUNTRY_CODE_PATTERN, { error: 'Use a 2-letter country code.' })
      .nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update.' });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGINATION.maxLimit).default(PAGINATION.defaultLimit),
});

/** R13.1 subset used from M1 for the admin users list. */
export const adminUserListSchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(UserRole).optional(),
  status: z.enum(UserStatus).optional(),
});
export type AdminUserListInput = z.infer<typeof adminUserListSchema>;

/** R02.9 / R13.4 — only player ⇄ club_admin can be set from the API. */
export const adminSetRoleSchema = z.object({
  role: z.enum([UserRole.PLAYER, UserRole.CLUB_ADMIN]),
  reason: z.string().trim().min(3).max(500),
});

export const adminAccountActionSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  /** Suspend only: ISO timestamp; omit for indefinite. */
  until: z.iso.datetime().optional(),
});
