'use client';
import { useEffect, useState } from 'react';
import { CYBER_WEEK } from './cyberWeekData';

export type Countdown = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
};

function diff(endsAt: string): Countdown {
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  const seconds = Math.floor(ms / 1000);
  return {
    days: Math.floor(seconds / 86400),
    hours: Math.floor((seconds % 86400) / 3600),
    minutes: Math.floor((seconds % 3600) / 60),
    seconds: seconds % 60,
    expired: false,
  };
}

/** Ticks once a second. Starts at the server-safe "not expired, all zero" shape
 * so hydration never mismatches, then syncs to the real value on mount. */
export function useCyberWeekCountdown(endsAt: string = CYBER_WEEK.endsAt): Countdown {
  const [value, setValue] = useState<Countdown>({ days: 0, hours: 0, minutes: 0, seconds: 0, expired: false });

  useEffect(() => {
    setValue(diff(endsAt));
    const id = window.setInterval(() => setValue(diff(endsAt)), 1000);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return value;
}
