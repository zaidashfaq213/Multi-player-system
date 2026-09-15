import 'server-only';
import { isProduction } from '@/server/config/env';

type Level = 'debug' | 'info' | 'warn' | 'error';

/** Structured JSON lines so the client's log aggregator can index them; pretty in dev. */
function write(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  if (level === 'debug' && isProduction) return;
  const entry = { ts: new Date().toISOString(), level, msg, ...fields };
  const line = isProduction ? JSON.stringify(entry) : `[${level}] ${msg} ${JSON.stringify(fields)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, fields?: Record<string, unknown>) => write('debug', msg, fields),
  info: (msg: string, fields?: Record<string, unknown>) => write('info', msg, fields),
  warn: (msg: string, fields?: Record<string, unknown>) => write('warn', msg, fields),
  error: (msg: string, fields?: Record<string, unknown>) => write('error', msg, fields),
};
