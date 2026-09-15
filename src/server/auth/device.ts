import { UAParser } from 'ua-parser-js';
import { DeviceType } from '@/shared/enums';

export interface DeviceInfo {
  type: DeviceType;
  label: string;
}

/** R02.11 — classify the User-Agent for the sessions list. */
export function parseDevice(userAgent: string | null | undefined): DeviceInfo {
  if (!userAgent) return { type: DeviceType.UNKNOWN, label: 'Unknown device' };
  const ua = new UAParser(userAgent).getResult();
  const rawType = ua.device.type;
  let type: DeviceType = DeviceType.DESKTOP;
  if (rawType === 'mobile') type = DeviceType.MOBILE;
  else if (rawType === 'tablet') type = DeviceType.TABLET;
  else if (/bot|crawler|spider|curl|wget|python-requests/i.test(userAgent)) type = DeviceType.BOT;
  const browser = ua.browser.name ?? (type === DeviceType.BOT ? 'Bot' : 'App');
  const os = ua.os.name ? ` on ${ua.os.name}${ua.os.version ? ' ' + ua.os.version : ''}` : '';
  return { type, label: `${browser}${os}` };
}
