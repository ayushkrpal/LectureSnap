import {getRecommendedCourses} from '../src/services/courseRecommender';
import {computeWeekInfo, parseTimeToMinutes} from '../src/utils/dateWeekUtils';
import {Course, TimetableSlot} from '../src/types/models';

describe('courseRecommender', () => {
  const courses: Course[] = [
    {id: 1, name: 'Data Structures', color: '#4F46E5', createdAt: 1},
    {id: 2, name: 'Operating Systems', color: '#0D9488', createdAt: 1},
    {id: 3, name: 'Database Systems', color: '#D97706', createdAt: 1},
    {id: 4, name: 'Computer Networks', color: '#E11D48', createdAt: 1},
    {id: 5, name: 'Software Engineering', color: '#2563EB', createdAt: 1},
    {id: 6, name: 'Calculus', color: '#059669', createdAt: 1},
    {id: 7, name: 'Physics', color: '#7C3AED', createdAt: 1},
  ];

  const slots: TimetableSlot[] = [
    {id: 1, courseId: 1, dayOfWeek: 1, startMinutes: 600, endMinutes: 660, room: '101'}, // Mon 10:00-11:00
    {id: 2, courseId: 2, dayOfWeek: 1, startMinutes: 660, endMinutes: 720, room: '102'}, // Mon 11:00-12:00
    {id: 3, courseId: 3, dayOfWeek: 1, startMinutes: 780, endMinutes: 840, room: '103'}, // Mon 13:00-14:00
    {id: 4, courseId: 4, dayOfWeek: 2, startMinutes: 540, endMinutes: 600, room: '201'}, // Tue 09:00-10:00
    {id: 5, courseId: 5, dayOfWeek: 3, startMinutes: 540, endMinutes: 600, room: '202'}, // Wed 09:00-10:00
    {id: 6, courseId: 6, dayOfWeek: 4, startMinutes: 540, endMinutes: 600, room: '203'}, // Thu 09:00-10:00
    {id: 7, courseId: 7, dayOfWeek: 5, startMinutes: 540, endMinutes: 600, room: '204'}, // Fri 09:00-10:00
  ];

  test('ranks currently happening class #1 and caps recommendations at 6', () => {
    // Monday at 10:30 AM (2026-08-03 is a Monday)
    const now = new Date(2026, 7, 3, 10, 30, 0);
    const recommended = getRecommendedCourses(courses, slots, now, 6);

    expect(recommended).toHaveLength(6);
    expect(recommended[0].course.name).toBe('Data Structures');
    expect(recommended[0].isHappeningNow).toBe(true);
    expect(recommended[0].distanceMinutes).toBe(0);
    expect(recommended[1].course.name).toBe('Operating Systems');
  });

  test('ranks today finished classes ahead of tomorrow morning classes', () => {
    // Wednesday at 9:30 PM (2026-08-05 is a Wednesday)
    const now = new Date(2026, 7, 5, 21, 30, 0);
    const recommended = getRecommendedCourses(courses, slots, now, 6);

    // Software Engineering (Wed 9 AM, today) must beat Calculus (Thu 9 AM, tomorrow)
    expect(recommended[0].course.name).toBe('Software Engineering');
    const wedIdx = recommended.findIndex(
      r => r.course.name === 'Software Engineering',
    );
    const thuIdx = recommended.findIndex(r => r.course.name === 'Calculus');
    expect(wedIdx).toBeLessThan(thuIdx);
  });
});

describe('dateWeekUtils', () => {
  test('computes Week 1 and Week 2 from semester start date', () => {
    const week1 = computeWeekInfo(new Date(2026, 7, 5), '2026-08-03');
    expect(week1.weekNumber).toBe(1);
    expect(week1.dateKey).toBe('2026-08-05');

    const week2 = computeWeekInfo(new Date(2026, 7, 11), '2026-08-03');
    expect(week2.weekNumber).toBe(2);
    expect(week2.dateKey).toBe('2026-08-11');
  });

  test('parses 24-hour and 12-hour times', () => {
    expect(parseTimeToMinutes('14:30')).toBe(870);
    expect(parseTimeToMinutes('2:30 PM')).toBe(870);
  });
});
