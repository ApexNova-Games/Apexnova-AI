// Zero-dependency NOAA solar sunrise/sunset & fixed auto-theme scheduler for APEXNOVA AI.
import type { AutoThemeSchedule, ThemePresetId } from '../types/apex';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function minutesToHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function hhmmToMinutes(hhmm: string, fallbackMinutes: number): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!m) return fallbackMinutes;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallbackMinutes;
  }
  return h * 60 + min;
}

/**
 * Computes approximate local sunrise & sunset (minutes since local midnight) using
 * the NOAA solar zenith algorithm for a given latitude/longitude and date.
 */
export function computeLocalSunMinutes(
  date: Date,
  latitude?: number | null,
  longitude?: number | null
): { sunriseMin: number; sunsetMin: number; isEstimated: boolean } {
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / 86_400_000);

  // If user has not shared geolocation, provide a seasonal estimate based on day of year
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    // Northern/mid-latitude smooth seasonal wave (~05:45 summer solstice to ~07:15 winter solstice)
    const seasonalOffsetMin = Math.round(Math.cos(((dayOfYear - 172) / 365) * 2 * Math.PI) * 42);
    return {
      sunriseMin: 6 * 60 + 30 - seasonalOffsetMin,
      sunsetMin: 18 * 60 + 30 + seasonalOffsetMin,
      isEstimated: true,
    };
  }

  const clampedLat = Math.max(-65, Math.min(65, latitude));
  const tzOffsetHours = -date.getTimezoneOffset() / 60;

  const calcEvent = (isSunrise: boolean): number => {
    const lngHour = longitude / 15;
    const t = dayOfYear + ((isSunrise ? 6 : 18) - lngHour) / 24;
    const M = 0.9856 * t - 3.289;
    let L = M + 1.916 * Math.sin(M * DEG2RAD) + 0.02 * Math.sin(2 * M * DEG2RAD) + 282.634;
    L = ((L % 360) + 360) % 360;

    let RA = RAD2DEG * Math.atan(0.91764 * Math.tan(L * DEG2RAD));
    RA = ((RA % 360) + 360) % 360;
    const lQuadrant = Math.floor(L / 90) * 90;
    const raQuadrant = Math.floor(RA / 90) * 90;
    RA = (RA + (lQuadrant - raQuadrant)) / 15;

    const sinDec = 0.39782 * Math.sin(L * DEG2RAD);
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH =
      (Math.cos(90.833 * DEG2RAD) - sinDec * Math.sin(clampedLat * DEG2RAD)) /
      (cosDec * Math.cos(clampedLat * DEG2RAD));

    if (cosH > 1) return isSunrise ? 7 * 60 : 17 * 60;
    if (cosH < -1) return isSunrise ? 5 * 60 : 21 * 60;

    const H = (isSunrise ? 360 - RAD2DEG * Math.acos(cosH) : RAD2DEG * Math.acos(cosH)) / 15;
    const T = H + RA - 0.06571 * t - 6.622;
    let UT = T - lngHour;
    UT = ((UT % 24) + 24) % 24;
    let localHours = UT + tzOffsetHours;
    localHours = ((localHours % 24) + 24) % 24;
    return Math.round(localHours * 60);
  };

  return {
    sunriseMin: calcEvent(true),
    sunsetMin: calcEvent(false),
    isEstimated: false,
  };
}

export interface ScheduledThemeEvaluation {
  activePreset: ThemePresetId;
  isDaytime: boolean;
  dayStartHHMM: string;
  nightStartHHMM: string;
  nextSwitchHHMM: string;
  nextPreset: ThemePresetId;
  isEstimatedSun: boolean;
}

export function evaluateAutoThemeSchedule(
  schedule: AutoThemeSchedule,
  now: Date = new Date()
): ScheduledThemeEvaluation {
  const dayPreset: ThemePresetId = schedule.dayPreset || 'light';
  const nightPreset: ThemePresetId = schedule.nightPreset || 'midnight';

  let dayStartMin: number;
  let nightStartMin: number;
  let isEstimatedSun = false;

  if (schedule.mode === 'sun') {
    const sun = computeLocalSunMinutes(now, schedule.latitude, schedule.longitude);
    dayStartMin = sun.sunriseMin;
    nightStartMin = sun.sunsetMin;
    isEstimatedSun = sun.isEstimated;
  } else {
    dayStartMin = hhmmToMinutes(schedule.dayStartTime, 7 * 60);
    nightStartMin = hhmmToMinutes(schedule.nightStartTime, 19 * 60);
  }

  const nowMin = now.getHours() * 60 + now.getMinutes();

  let isDaytime: boolean;
  if (dayStartMin < nightStartMin) {
    isDaytime = nowMin >= dayStartMin && nowMin < nightStartMin;
  } else {
    // Wrap-around schedule (e.g., day starts at 20:00, night at 06:00)
    isDaytime = nowMin >= dayStartMin || nowMin < nightStartMin;
  }

  return {
    activePreset: isDaytime ? dayPreset : nightPreset,
    isDaytime,
    dayStartHHMM: minutesToHHMM(dayStartMin),
    nightStartHHMM: minutesToHHMM(nightStartMin),
    nextSwitchHHMM: isDaytime ? minutesToHHMM(nightStartMin) : minutesToHHMM(dayStartMin),
    nextPreset: isDaytime ? nightPreset : dayPreset,
    isEstimatedSun,
  };
}
