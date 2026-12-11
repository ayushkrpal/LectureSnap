import {Course, RecommendedCourse, TimetableSlot} from '../types/models';
import {
  getDayNameShort,
  getIsoDayOfWeek,
  minutesTo12Hour,
} from '../utils/dateWeekUtils';

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
const SOON_THRESHOLD_MINUTES = 60;

/**
 * Computes a student-friendly relevance distance in minutes for a timetable slot:
 * 1. Currently in session -> 0 (always #1)
 * 2. Starting very soon (within 60 min) -> exact minutes until start
 * 3. Recently finished classes (today, then yesterday, etc.) -> exact minutes since end
 * 4. Upcoming classes further in the future (> 60 min away) -> penalized by 1 day
 *    so today's already-held classes always rank above tomorrow's classes.
 */
function slotRelevanceDistance(
  nowWeekMinute: number,
  slotStartWeek: number,
  slotEndWeek: number,
): number {
  const minutesSinceEnd =
    (nowWeekMinute - slotEndWeek + MINUTES_PER_WEEK) % MINUTES_PER_WEEK;
  const minutesUntilStart =
    (slotStartWeek - nowWeekMinute + MINUTES_PER_WEEK) % MINUTES_PER_WEEK;

  // Starting soon (e.g., student arrived early for the next class)
  if (minutesUntilStart <= SOON_THRESHOLD_MINUTES) {
    return minutesUntilStart;
  }

  // Compare recently finished vs. further-ahead upcoming (future penalized by 1 day)
  return Math.min(minutesSinceEnd, minutesUntilStart + MINUTES_PER_DAY);
}

/**
 * Ranks courses by schedule relevance in the weekly timetable.
 * Any class currently in session gets distance 0 and appears #1 at the top.
 * Today's already-held classes rank ahead of tomorrow's future classes.
 * Returns up to `limit` (default 6) recommended course folders.
 */
export function getRecommendedCourses(
  courses: Course[],
  slots: TimetableSlot[],
  now: Date = new Date(),
  limit: number = 6,
): RecommendedCourse[] {
  const todayIso = getIsoDayOfWeek(now);
  const nowMinutesToday = now.getHours() * 60 + now.getMinutes();
  const nowWeekMinute = (todayIso - 1) * MINUTES_PER_DAY + nowMinutesToday;

  const slotsByCourse = new Map<number, TimetableSlot[]>();
  for (const slot of slots) {
    const list = slotsByCourse.get(slot.courseId) ?? [];
    list.push(slot);
    slotsByCourse.set(slot.courseId, list);
  }

  const ranked: RecommendedCourse[] = courses.map(course => {
    const courseSlots = slotsByCourse.get(course.id) ?? [];

    if (courseSlots.length === 0) {
      return {
        course,
        distanceMinutes: MINUTES_PER_WEEK * 2,
        scheduleHint: 'No scheduled time',
        isHappeningNow: false,
      };
    }

    let bestDistance = MINUTES_PER_WEEK * 2;
    let bestSlot: TimetableSlot = courseSlots[0];
    let happeningNow = false;

    for (const slot of courseSlots) {
      const slotStartWeek =
        (slot.dayOfWeek - 1) * MINUTES_PER_DAY + slot.startMinutes;
      const slotEndWeek =
        (slot.dayOfWeek - 1) * MINUTES_PER_DAY + slot.endMinutes;

      if (nowWeekMinute >= slotStartWeek && nowWeekMinute <= slotEndWeek) {
        bestDistance = 0;
        bestSlot = slot;
        happeningNow = true;
        break;
      }

      const dist = slotRelevanceDistance(
        nowWeekMinute,
        slotStartWeek,
        slotEndWeek,
      );

      if (dist < bestDistance) {
        bestDistance = dist;
        bestSlot = slot;
      }
    }

    let scheduleHint: string;
    if (happeningNow) {
      scheduleHint = `In session until ${minutesTo12Hour(bestSlot.endMinutes)}`;
    } else if (bestSlot.dayOfWeek === todayIso) {
      scheduleHint = `Today ${minutesTo12Hour(bestSlot.startMinutes)}`;
    } else {
      scheduleHint = `${getDayNameShort(bestSlot.dayOfWeek)} ${minutesTo12Hour(
        bestSlot.startMinutes,
      )}`;
    }

    return {
      course,
      distanceMinutes: bestDistance,
      scheduleHint,
      isHappeningNow: happeningNow,
    };
  });

  ranked.sort((a, b) => {
    if (a.distanceMinutes !== b.distanceMinutes) {
      return a.distanceMinutes - b.distanceMinutes;
    }
    return a.course.name.localeCompare(b.course.name);
  });

  return ranked.slice(0, limit);
}
