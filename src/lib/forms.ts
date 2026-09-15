'use client';

import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiClientError } from './api';

/**
 * Maps the API's `details` (field → messages) onto react-hook-form errors, and returns a
 * top-level message for anything that is not field-specific.
 */
export function applyApiErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string {
  if (!(err instanceof ApiClientError)) return 'Something went wrong. Please try again.';
  let mappedAny = false;
  for (const [field, messages] of Object.entries(err.details ?? {})) {
    if ((fields as readonly string[]).includes(field)) {
      setError(field as Path<T>, { type: 'server', message: messages[0] });
      mappedAny = true;
    }
  }
  return mappedAny ? '' : err.message;
}
