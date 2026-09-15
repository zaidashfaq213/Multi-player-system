import 'server-only';
import sharp from 'sharp';
import { prisma } from '@/server/db/prisma';
import { storage } from '@/server/storage';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { logger } from '@/server/http/logger';
import { AVATAR_ALLOWED_MIME, AVATAR_MAX_BYTES, AVATAR_SIZES } from '@/shared/constants';

/**
 * R02.8 — JPEG/PNG/WebP ≤ 5 MB, resized server-side to 256×256 and 64×64 (WebP), stored in
 * object storage; the previous avatar is deleted after the new one is saved.
 */
export async function replaceAvatar(
  userId: string,
  file: File,
): Promise<{ avatarKey: string; avatarThumbKey: string }> {
  if (!(AVATAR_ALLOWED_MIME as readonly string[]).includes(file.type)) {
    throw ApiError.badRequest(
      ErrorCode.UPLOAD_INVALID_TYPE,
      'Avatar must be a JPEG, PNG or WebP image.',
    );
  }
  if (file.size > AVATAR_MAX_BYTES) {
    throw ApiError.tooLarge(ErrorCode.UPLOAD_TOO_LARGE, 'Avatar must be 5 MB or smaller.');
  }

  const input = Buffer.from(await file.arrayBuffer());
  let full: Buffer;
  let thumb: Buffer;
  try {
    // `sharp` re-encodes, which also strips metadata and neutralises malformed image payloads.
    const base = sharp(input, { failOn: 'error', limitInputPixels: 40_000_000 }).rotate();
    full = await base
      .clone()
      .resize(AVATAR_SIZES.full, AVATAR_SIZES.full, { fit: 'cover' })
      .webp({ quality: 88 })
      .toBuffer();
    thumb = await base
      .clone()
      .resize(AVATAR_SIZES.thumb, AVATAR_SIZES.thumb, { fit: 'cover' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw ApiError.badRequest(
      ErrorCode.UPLOAD_INVALID_IMAGE,
      'The file could not be read as an image.',
    );
  }

  const version = crypto.randomUUID();
  const avatarKey = `avatars/${userId}/${version}-${AVATAR_SIZES.full}.webp`;
  const avatarThumbKey = `avatars/${userId}/${version}-${AVATAR_SIZES.thumb}.webp`;
  await Promise.all([
    storage.put({ key: avatarKey, body: full, contentType: 'image/webp' }),
    storage.put({ key: avatarThumbKey, body: thumb, contentType: 'image/webp' }),
  ]);

  // Swap the reference, then delete the old objects (they are no longer referenced).
  const previous = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarKey: true, avatarThumbKey: true },
  });
  await prisma.user.update({ where: { id: userId }, data: { avatarKey, avatarThumbKey } });
  await deleteObjects([previous?.avatarKey ?? null, previous?.avatarThumbKey ?? null]);
  return { avatarKey, avatarThumbKey };
}

export async function removeAvatar(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarKey: true, avatarThumbKey: true },
  });
  if (!user) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
  await prisma.user.update({
    where: { id: userId },
    data: { avatarKey: null, avatarThumbKey: null },
  });
  await deleteObjects([user.avatarKey, user.avatarThumbKey]);
}

export async function deleteObjects(keys: (string | null)[]): Promise<void> {
  await Promise.all(
    keys
      .filter((k): k is string => !!k)
      .map((k) =>
        storage
          .delete(k)
          .catch((err: Error) =>
            logger.warn('avatar delete failed', { key: k, error: err.message }),
          ),
      ),
  );
}
