export const DAY_NAMES_FULL = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const DAY_NAMES_SHORT = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Returns 1 for Monday ... 7 for Sunday */
export function getIsoDayOfWeek(date: Date = new Date()): number {
  const jsDay = date.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return jsDay === 0 ? 7 : jsDay;
}

export function getDayNameFull(dayOfWeek: number): string {
  return DAY_NAMES_FULL[Math.max(0, Math.min(6, dayOfWeek - 1))];
}

export function getDayNameShort(dayOfWeek: number): string {
  return DAY_NAMES_SHORT[Math.max(0, Math.min(6, dayOfWeek - 1))];
}

/** Converts "HH:MM" (24h) to minutes since midnight */
export function parseTimeToMinutes(timeStr: string): number {
  const cleaned = timeStr.trim();
  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) {
    return 9 * 60;
  }
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridian = match[3]?.toUpperCase();

  if (meridian === 'PM' && hours < 12) {
    hours += 12;
  } else if (meridian === 'AM' && hours === 12) {
    hours = 0;
  }

  hours = Math.max(0, Math.min(23, hours));
  const safeMin = Math.max(0, Math.min(59, minutes));
  return hours * 60 + safeMin;
}

/** Formats minutes since midnight into "09:30" (24h) */
export function minutesTo24Hour(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Formats minutes since midnight into "9:30 AM" */
export function minutesTo12Hour(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/** Returns "YYYY-MM-DD" in local timezone */
export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses "YYYY-MM-DD" into a local midnight Date */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(n => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/** Returns the Monday (local midnight) of the week containing `date` */
export function getMondayOfWeek(date: Date = new Date()): Date {
  const copy = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0,
    0,
    0,
    0,
  );
  const isoDay = getIsoDayOfWeek(copy); // 1..7
  copy.setDate(copy.getDate() - (isoDay - 1));
  return copy;
}

/** Formats "YYYY-MM-DD" as "Tue, Aug 4" */
export function formatDateKeyFriendly(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const day = getDayNameShort(getIsoDayOfWeek(d));
  const month = MONTH_NAMES_SHORT[d.getMonth()];
  return `${day}, ${month} ${d.getDate()}`;
}

/** Formats epoch ms as "10:15 AM" */
export function formatTimeFromTimestamp(epochMs: number): string {
  const d = new Date(epochMs);
  return minutesTo12Hour(d.getHours() * 60 + d.getMinutes());
}

/** Formats file size in bytes into human-readable string */
export function formatFileSize(bytes: number): string {
  if (bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Computes the Week Number & Week Label (e.g. "Week 1 (Aug 04 - Aug 10)")
 * relative to the semester start date (anchored on Monday of that week).
 */
export function computeWeekInfo(
  targetDate: Date,
  semesterStartDateKey: string,
): {weekNumber: number; weekLabel: string; dateKey: string} {
  const targetMonday = getMondayOfWeek(targetDate);
  const semesterMonday = getMondayOfWeek(parseDateKey(semesterStartDateKey));

  const diffDays = Math.round(
    (targetMonday.getTime() - semesterMonday.getTime()) / (1000 * 60 * 60 * 24),
  );
  const weekNumber = Math.max(1, Math.floor(diffDays / 7) + 1);

  const sunday = new Date(targetMonday);
  sunday.setDate(targetMonday.getDate() + 6);

  const startStr = `${MONTH_NAMES_SHORT[targetMonday.getMonth()]} ${String(
    targetMonday.getDate(),
  ).padStart(2, '0')}`;
  const endStr = `${MONTH_NAMES_SHORT[sunday.getMonth()]} ${String(
    sunday.getDate(),
  ).padStart(2, '0')}`;

  return {
    weekNumber,
    weekLabel: `Week ${weekNumber} (${startStr} - ${endStr})`,
    dateKey: toDateKey(targetDate),
  };
}

export interface MergedClassSession {
  courseId: number;
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  slotIds: number[];
}

/**
 * Merges consecutive slots of the same course on the same day (gap <= 15 min)
 * into a single class session so back-to-back periods count as 1 class.
 */
export function groupConsecutiveSlots<
  T extends {
    id: number;
    courseId: number;
    dayOfWeek: number;
    startMinutes: number;
    endMinutes: number;
  },
>(slots: T[], maxGapMinutes: number = 15): MergedClassSession[] {
  const byCourseDay = new Map<string, T[]>();
  for (const slot of slots) {
    const key = `${slot.courseId}_${slot.dayOfWeek}`;
    const list = byCourseDay.get(key);
    if (list) {
      list.push(slot);
    } else {
      byCourseDay.set(key, [slot]);
    }
  }

  const sessions: MergedClassSession[] = [];
  byCourseDay.forEach(group => {
    group.sort((a, b) => a.startMinutes - b.startMinutes);
    let current: MergedClassSession | null = null;
    for (const slot of group) {
      if (
        current &&
        slot.startMinutes - current.endMinutes <= maxGapMinutes
      ) {
        current.endMinutes = Math.max(current.endMinutes, slot.endMinutes);
        current.slotIds.push(slot.id);
      } else {
        if (current) {
          sessions.push(current);
        }
        current = {
          courseId: slot.courseId,
          dayOfWeek: slot.dayOfWeek,
          startMinutes: slot.startMinutes,
          endMinutes: slot.endMinutes,
          slotIds: [slot.id],
        };
      }
    }
    if (current) {
      sessions.push(current);
    }
  });

  return sessions;
}

/**
 * Counts how many scheduled class sessions have happened per course
 * from semesterStartDateKey up to the current date and time (now).
 * Consecutive slots of the same course on the same day count as 1 class.
 * For today, only classes whose start time has already been reached are counted.
 */
export function countScheduledClassesByCourse(
  slots: Array<{
    id: number;
    courseId: number;
    dayOfWeek: number;
    startMinutes: number;
    endMinutes: number;
  }>,
  semesterStartDateKey: string,
  now: Date = new Date(),
): Record<number, number> {
  const start = parseDateKey(semesterStartDateKey);
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const daysBeforeToday = Math.round(
    (todayMidnight.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  );

  // Semester hasn't started yet
  if (daysBeforeToday < 0) {
    return {};
  }

  const startIso = getIsoDayOfWeek(start); // 1..7
  const todayIso = getIsoDayOfWeek(now); // 1..7
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // Count full days strictly before today: [start .. yesterday]
  const weekdayBeforeToday: Record<number, number> = {};
  const fullWeeks = Math.floor(daysBeforeToday / 7);
  const remainder = daysBeforeToday % 7;
  for (let d = 1; d <= 7; d++) {
    const offset = (d - startIso + 7) % 7;
    weekdayBeforeToday[d] = fullWeeks + (offset < remainder ? 1 : 0);
  }

  const sessions = groupConsecutiveSlots(slots);
  const counts: Record<number, number> = {};
  for (const session of sessions) {
    let total = weekdayBeforeToday[session.dayOfWeek] ?? 0;
    // For today, include the session only if it has already started by now
    if (session.dayOfWeek === todayIso && session.startMinutes <= nowMinutes) {
      total += 1;
    }
    counts[session.courseId] = (counts[session.courseId] ?? 0) + total;
  }
  return counts;
}
