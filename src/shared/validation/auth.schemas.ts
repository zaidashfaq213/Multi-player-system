import { z } from 'zod';
import {
  DISPLAY_NAME_MAX_LENGTH,
  MINIMUM_AGE_YEARS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
  USERNAME_PATTERN,
  USERNAME_RULE_MESSAGE,
} from '../constants';

/**
 * Zod schemas shared by the API route handlers (server validation — R16.3) and the web /
 * mobile forms (client validation). One definition, both sides.
 */

export const emailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email({ error: 'Enter a valid email address.' }));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, {
    error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
  })
  .max(PASSWORD_MAX_LENGTH, {
    error: `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`,
  })
  .regex(PASSWORD_PATTERN, { error: 'Include at least one uppercase letter and one number.' });

export const usernameSchema = z
  .string()
  .trim()
  .regex(USERNAME_PATTERN, { error: USERNAME_RULE_MESSAGE });

export const dateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Use the format YYYY-MM-DD.' })
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), { error: 'Enter a real date.' })
  .refine(
    (v) => {
      const dob = new Date(`${v}T00:00:00Z`);
      const now = new Date();
      let age = now.getUTCFullYear() - dob.getUTCFullYear();
      const m = now.getUTCMonth() - dob.getUTCMonth();
      if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age -= 1;
      return age >= MINIMUM_AGE_YEARS && age < 120;
    },
    { error: `You must be at least ${MINIMUM_AGE_YEARS} years old.` },
  );

/** R02.1 */
export const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
  dateOfBirth: dateOfBirthSchema,
  displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX_LENGTH).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Enter your password.' }).max(PASSWORD_MAX_LENGTH),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  /** Mobile clients send the refresh token in the body; web relies on the httpOnly cookie. */
  refreshToken: z.string().min(16).max(256).optional(),
});

export const verifyEmailSchema = z.object({ token: z.string().min(16).max(256) });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(16).max(256),
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
