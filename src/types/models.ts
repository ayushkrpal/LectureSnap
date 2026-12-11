export type ResourceType = 'image' | 'pdf';
export type FolderCategory = 'course' | 'other';
export type FolderLayout = 'course' | 'normal';

export interface Course {
  id: number;
  name: string;
  color: string;
  createdAt: number;
  category?: FolderCategory;
  folderLayout?: FolderLayout;
}

export interface CourseWithStats extends Course {
  photoCount: number;
  pdfCount: number;
  weekCount: number;
  latestUpdatedAt: number | null;
}

export interface TimetableSlot {
  id: number;
  courseId: number;
  /** 1 = Monday, 2 = Tuesday, ..., 7 = Sunday */
  dayOfWeek: number;
  /** Minutes since midnight, e.g., 10:00 AM = 600 */
  startMinutes: number;
  /** Minutes since midnight, e.g., 11:00 AM = 660 */
  endMinutes: number;
  room: string;
}

export interface TimetableSlotWithCourse extends TimetableSlot {
  courseName: string;
  courseColor: string;
}

export interface ExtractedSlot {
  id: string;
  courseName: string;
  dayOfWeek: number;
  startTime: string; // "HH:MM" 24-hour
  endTime: string;   // "HH:MM" 24-hour
  room: string;
}

export interface CourseResource {
  id: number;
  courseId: number;
  resourceType: ResourceType;
  title: string;
  weekNumber: number;
  weekLabel: string;
  dateKey: string; // "YYYY-MM-DD"
  filePath: string;
  fileSize: number;
  caption: string;
  createdAt: number;
}

export interface WeekFolderGroup {
  weekNumber: number;
  weekLabel: string;
  dateCount: number;
  photoCount: number;
  pdfCount: number;
  latestAt: number;
}

export interface DateFolderGroup {
  dateKey: string;
  weekNumber: number;
  weekLabel: string;
  photoCount: number;
  pdfCount: number;
  previewImagePath: string | null;
  latestAt: number;
}

export interface RecommendedCourse {
  course: Course;
  /** Distance in minutes from the current time (0 means happening right now) */
  distanceMinutes: number;
  /** Human-readable hint like "Happening now" or "Mon 10:00 AM" */
  scheduleHint: string;
  isHappeningNow: boolean;
}
