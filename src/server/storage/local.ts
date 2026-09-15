import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PutObjectInput, StorageProvider } from './provider';

/** Development-only driver: writes under ./storage and serves via /api/v1/files/[...key]. */
export class LocalStorageProvider implements StorageProvider {
  constructor(
    private readonly rootDir: string,
    private readonly publicBaseUrl: string,
  ) {}

  private resolve(key: string): string {
    const safe = path.normalize(key).replace(/^(\.\.[/\\])+/, '');
    return path.join(this.rootDir, safe);
  }

  async put({ key, body }: PutObjectInput): Promise<void> {
    const file = this.resolve(key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.resolve(key), { force: true });
  }

  getUrl(key: string): Promise<string> {
    return Promise.resolve(`${this.publicBaseUrl}/${key}`);
  }

  /** Used by FilesController to stream a file back. */
  async read(key: string): Promise<Buffer | null> {
    try {
      return await fs.readFile(this.resolve(key));
    } catch {
      return null;
    }
  }
}
