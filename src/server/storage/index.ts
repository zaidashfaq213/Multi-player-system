import 'server-only';
import path from 'node:path';
import { env } from '@/server/config/env';
import { API_BASE_PATH } from '@/shared/constants';
import { LocalStorageProvider } from './local';
import { S3StorageProvider } from './s3';
import type { StorageProvider } from './provider';

export const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), 'storage');

function createStorage(): StorageProvider {
  if (env.STORAGE_DRIVER === 's3') return new S3StorageProvider(env);
  return new LocalStorageProvider(
    LOCAL_STORAGE_ROOT,
    `${env.APP_PUBLIC_URL}${API_BASE_PATH}/files`,
  );
}

const globalForStorage = globalThis as unknown as { __clubStorage?: StorageProvider };
export const storage: StorageProvider =
  globalForStorage.__clubStorage ?? (globalForStorage.__clubStorage = createStorage());

export type { StorageProvider } from './provider';
export { LocalStorageProvider } from './local';
