'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api';
import { applyApiErrors } from '@/lib/forms';
import type { UserProfile } from '@/shared/api';
import { AVATAR_MAX_BYTES, BIO_MAX_LENGTH } from '@/shared/constants';
import { updateProfileSchema, type UpdateProfileInput } from '@/shared/validation';

export function ProfileForm({ user }: { user: UserProfile }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      displayName: user.displayName,
      bio: user.bio ?? '',
      country: user.country ?? '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await api('/users/me', {
        method: 'PATCH',
        body: { ...values, bio: values.bio || null, country: values.country || null },
      });
      toast.success('Profile saved.');
      router.refresh();
    } catch (err) {
      const msg = applyApiErrors(err, setError, ['displayName', 'bio', 'country']);
      if (msg) toast.error(msg);
    }
  });

  async function onAvatar(file: File | undefined) {
    if (!file) return;
    if (file.size > AVATAR_MAX_BYTES) return toast.error('Avatar must be 5 MB or smaller.');
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    try {
      await api('/users/me/avatar', { method: 'PUT', form });
      toast.success('Avatar updated.');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeAvatar() {
    setUploading(true);
    try {
      await api('/users/me/avatar', { method: 'DELETE' });
      toast.success('Avatar removed.');
      router.refresh();
    } finally {
      setUploading(false);
    }
  }

  const bio = useWatch({ control, name: 'bio' }) ?? '';

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <div className="flex items-center gap-4">
        <Avatar name={user.displayName} src={user.avatarUrl} size="xl" />
        <div className="space-y-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => onAvatar(e.target.files?.[0])}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={uploading}
              onClick={() => fileRef.current?.click()}
            >
              Upload photo
            </Button>
            {user.avatarUrl ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={uploading}
                onClick={removeAvatar}
              >
                Remove
              </Button>
            ) : null}
          </div>
          <p className="text-[12px] text-fg-muted">
            JPEG, PNG or WebP · max 5 MB · cropped to a square.
          </p>
        </div>
      </div>

      <Field label="Display name" htmlFor="displayName" error={errors.displayName?.message}>
        <Input id="displayName" invalid={!!errors.displayName} {...register('displayName')} />
      </Field>
      <Field
        label="Bio"
        htmlFor="bio"
        hint={`${bio.length}/${BIO_MAX_LENGTH}`}
        error={errors.bio?.message}
      >
        <Textarea id="bio" maxLength={BIO_MAX_LENGTH} invalid={!!errors.bio} {...register('bio')} />
      </Field>
      <Field
        label="Country"
        htmlFor="country"
        hint="Two-letter code, e.g. NG"
        error={errors.country?.message}
      >
        <Input
          id="country"
          maxLength={2}
          className="w-28 uppercase"
          invalid={!!errors.country}
          {...register('country')}
        />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          Save changes
        </Button>
        <p className="text-[12px] text-fg-subtle">
          Username @{user.username} and email are fixed — contact support to change them.
        </p>
      </div>
    </form>
  );
}
