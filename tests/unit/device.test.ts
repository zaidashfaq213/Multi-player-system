import { describe, expect, it } from 'vitest';
import { parseDevice } from '@/server/auth/device';
import { DeviceType } from '@/shared/enums';

describe('parseDevice (R02.11)', () => {
  it('classifies desktop browsers', () => {
    const d = parseDevice(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36',
    );
    expect(d.type).toBe(DeviceType.DESKTOP);
    expect(d.label).toContain('Chrome');
  });
  it('classifies phones', () => {
    const d = parseDevice(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    );
    expect(d.type).toBe(DeviceType.MOBILE);
  });
  it('classifies bots and unknowns', () => {
    expect(parseDevice('curl/8.4.0').type).toBe(DeviceType.BOT);
    expect(parseDevice(null).type).toBe(DeviceType.UNKNOWN);
  });
});
