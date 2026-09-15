/**
 * R01.12 — provider-agnostic object storage. The API never writes user files to its own
 * disk in staging/production; `LocalStorageProvider` exists for local development only.
 */
export interface PutObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
  /** Cache-Control header to store with the object. */
  cacheControl?: string;
}

export interface StorageProvider {
  put(input: PutObjectInput): Promise<void>;
  delete(key: string): Promise<void>;
  /** Public or signed URL that a browser can load directly. */
  getUrl(key: string): Promise<string>;
}

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
