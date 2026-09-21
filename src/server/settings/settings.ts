import 'server-only';
import { prisma } from '@/server/db/prisma';
import { getJson, redis, setJson } from '@/server/redis/redis';
import {
  DEFAULT_MIN_ROSTER_TO_START,
  DEFAULT_ROSTER_CAPACITY,
  PLATFORM_SETTING_KEYS,
} from '@/shared/constants';

export interface PlatformSettings {
  rosterCapacity: number;
  minRosterToStart: number;
  platformFeePercent: number;
  defaultCurrency: string;
  readinessTimeoutSeconds: number;
  reconnectGraceSeconds: number;
}

const CACHE_KEY = 'settings:platform';

/** R03.3 / R04.1 — admin-configurable values, cached 60 s. */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  const cached = await getJson<PlatformSettings>(CACHE_KEY);
  if (cached) return cached;
  const rows = await prisma.platformSetting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value as unknown]));
  const num = (key: string, fallback: number) => {
    const v = map.get(key);
    return typeof v === 'number' ? v : fallback;
  };
  const settings: PlatformSettings = {
    rosterCapacity: num(PLATFORM_SETTING_KEYS.rosterCapacity, DEFAULT_ROSTER_CAPACITY),
    minRosterToStart: num(PLATFORM_SETTING_KEYS.minRosterToStart, DEFAULT_MIN_ROSTER_TO_START),
    platformFeePercent: num(PLATFORM_SETTING_KEYS.platformFeePercent, 10),
    defaultCurrency: (map.get(PLATFORM_SETTING_KEYS.defaultCurrency) as string) ?? 'USD',
    readinessTimeoutSeconds: num(PLATFORM_SETTING_KEYS.readinessTimeoutSeconds, 60),
    reconnectGraceSeconds: num(PLATFORM_SETTING_KEYS.reconnectGraceSeconds, 90),
  };
  await setJson(CACHE_KEY, settings, 60);
  return settings;
}

export async function updatePlatformSettings(
  patch: Partial<
    Pick<PlatformSettings, 'rosterCapacity' | 'minRosterToStart' | 'platformFeePercent'>
  >,
  adminId: string,
): Promise<PlatformSettings> {
  const writes: Array<[string, number]> = [];
  if (patch.rosterCapacity !== undefined)
    writes.push([PLATFORM_SETTING_KEYS.rosterCapacity, patch.rosterCapacity]);
  if (patch.minRosterToStart !== undefined)
    writes.push([PLATFORM_SETTING_KEYS.minRosterToStart, patch.minRosterToStart]);
  if (patch.platformFeePercent !== undefined)
    writes.push([PLATFORM_SETTING_KEYS.platformFeePercent, patch.platformFeePercent]);
  await prisma.$transaction(
    writes.map(([key, value]) =>
      prisma.platformSetting.upsert({
        where: { key },
        update: { value, updatedById: adminId },
        create: { key, value, updatedById: adminId },
      }),
    ),
  );
  await redis.del(CACHE_KEY);
  return getPlatformSettings();
}
