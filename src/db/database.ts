import SQLite, {SQLiteDatabase} from 'react-native-sqlite-storage';
import {pickCourseColor} from '../constants/colors';
import {
  Course,
  CourseResource,
  CourseWithStats,
  DateFolderGroup,
  ExtractedSlot,
  FolderCategory,
  FolderLayout,
  ResourceType,
  TimetableSlot,
  TimetableSlotWithCourse,
  WeekFolderGroup,
} from '../types/models';
import {
  getMondayOfWeek,
  groupConsecutiveSlots,
  parseTimeToMinutes,
  toDateKey,
} from '../utils/dateWeekUtils';
import {
  deleteCourseDirectory,
  deleteDateDirectory,
  deleteFileSafe,
  deleteWeekDirectory,
} from '../services/folderStorage';

SQLite.enablePromise(true);

let dbInstance: SQLiteDatabase | null = null;

async function getDb(): Promise<SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  const db = await SQLite.openDatabase({
    name: 'lecturesnap.db',
    location: 'default',
  });
  await db.executeSql('PRAGMA foreign_keys = ON;');
  dbInstance = db;
  return db;
}

export async function initDatabase(): Promise<void> {
  const db = await getDb();

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'course'
    );
  `);
  await ensureCategoryColumn(db);

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS timetable_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      day_of_week INTEGER NOT NULL,
      start_minutes INTEGER NOT NULL,
      end_minutes INTEGER NOT NULL,
      room TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS course_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      resource_type TEXT NOT NULL,
      title TEXT NOT NULL,
      week_number INTEGER NOT NULL,
      week_label TEXT NOT NULL,
      date_key TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      caption TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);

  await db.executeSql(`
    CREATE INDEX IF NOT EXISTS idx_resources_course_week_date
    ON course_resources(course_id, week_number, date_key);
  `);

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS attendance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot_id INTEGER NOT NULL,
      course_id INTEGER NOT NULL,
      date_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(slot_id, date_key),
      FOREIGN KEY (slot_id) REFERENCES timetable_slots(id) ON DELETE CASCADE,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);

  await ensureManualFoldersTables(db);
}

let manualFoldersTablesChecked = false;

async function ensureManualFoldersTables(db: SQLiteDatabase): Promise<void> {
  if (manualFoldersTablesChecked) {
    return;
  }
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS manual_weeks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      week_number INTEGER NOT NULL,
      week_label TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(course_id, week_number),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS manual_dates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      week_number INTEGER NOT NULL,
      date_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(course_id, week_number, date_key),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
  manualFoldersTablesChecked = true;
}

// ---------- Settings ----------

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const [res] = await db.executeSql(
    'SELECT value FROM app_settings WHERE key = ?;',
    [key],
  );
  if (res.rows.length === 0) {
    return null;
  }
  return String(res.rows.item(0).value);
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.executeSql(
    'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?);',
    [key, value],
  );
}

export async function getOrInitSemesterStartDate(): Promise<string> {
  const existing = await getSetting('semester_start_date');
  if (existing) {
    return existing;
  }
  const janFirstKey = `${new Date().getFullYear()}-01-01`;
  await setSetting('semester_start_date', janFirstKey);
  return janFirstKey;
}

// ---------- Courses ----------

let categoryColumnChecked = false;

async function ensureCategoryColumn(db: SQLiteDatabase): Promise<void> {
  if (categoryColumnChecked) {
    return;
  }
  const [info] = await db.executeSql('PRAGMA table_info(courses);');
  let hasCategory = false;
  let hasLayout = false;
  for (let i = 0; i < info.rows.length; i++) {
    const colName = String(info.rows.item(i).name);
    if (colName === 'category') {
      hasCategory = true;
    }
    if (colName === 'folder_layout') {
      hasLayout = true;
    }
  }
  if (!hasCategory) {
    await db.executeSql(
      "ALTER TABLE courses ADD COLUMN category TEXT NOT NULL DEFAULT 'course';",
    );
  }
  if (!hasLayout) {
    await db.executeSql(
      "ALTER TABLE courses ADD COLUMN folder_layout TEXT NOT NULL DEFAULT 'course';",
    );
  }
  await db.executeSql(
    "UPDATE courses SET name = 'Scan', category = 'other', folder_layout = 'normal' WHERE LOWER(name) = 'camscanner' AND NOT EXISTS (SELECT 1 FROM courses WHERE LOWER(name) = 'scan');",
  );
  await db.executeSql(
    "UPDATE courses SET category = 'other', folder_layout = 'normal' WHERE LOWER(name) = 'scan';",
  );
  categoryColumnChecked = true;
}

export async function getAllCourses(
  category?: FolderCategory,
): Promise<Course[]> {
  const db = await getDb();
  await ensureCategoryColumn(db);
  const [res] = category
    ? await db.executeSql(
        'SELECT id, name, color, created_at, category, folder_layout FROM courses WHERE category = ? ORDER BY created_at ASC, id ASC;',
        [category],
      )
    : await db.executeSql(
        'SELECT id, name, color, created_at, category, folder_layout FROM courses ORDER BY created_at ASC, id ASC;',
      );
  const items: Course[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    items.push({
      id: row.id,
      name: row.name,
      color: row.color,
      createdAt: row.created_at,
      category: row.category === 'other' ? 'other' : 'course',
      folderLayout: row.folder_layout === 'normal' ? 'normal' : 'course',
    });
  }
  return items;
}

export async function getCoursesWithStats(
  category?: FolderCategory,
): Promise<CourseWithStats[]> {
  const db = await getDb();
  await ensureCategoryColumn(db);
  await ensureManualFoldersTables(db);
  const whereClause = category ? 'WHERE c.category = ?' : '';
  const params = category ? [category] : [];
  const [res] = await db.executeSql(
    `
    SELECT
      c.id,
      c.name,
      c.color,
      c.created_at,
      c.category,
      c.folder_layout,
      COALESCE(SUM(CASE WHEN r.resource_type = 'image' THEN 1 ELSE 0 END), 0) AS photo_count,
      COALESCE(SUM(CASE WHEN r.resource_type = 'pdf' THEN 1 ELSE 0 END), 0) AS pdf_count,
      (
        SELECT COUNT(*) FROM (
          SELECT DISTINCT week_number FROM course_resources WHERE course_id = c.id
          UNION
          SELECT DISTINCT week_number FROM manual_weeks WHERE course_id = c.id
        )
      ) AS week_count,
      MAX(r.created_at) AS latest_updated_at
    FROM courses c
    LEFT JOIN course_resources r ON r.course_id = c.id
    ${whereClause}
    GROUP BY c.id
    ORDER BY c.created_at ASC, c.id ASC;
  `,
    params,
  );

  const items: CourseWithStats[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    items.push({
      id: row.id,
      name: row.name,
      color: row.color,
      createdAt: row.created_at,
      category: row.category === 'other' ? 'other' : 'course',
      folderLayout: row.folder_layout === 'normal' ? 'normal' : 'course',
      photoCount: Number(row.photo_count) || 0,
      pdfCount: Number(row.pdf_count) || 0,
      weekCount: Number(row.week_count) || 0,
      latestUpdatedAt: row.latest_updated_at ? Number(row.latest_updated_at) : null,
    });
  }
  return items;
}

export async function createCourse(
  name: string,
  color?: string,
  category: FolderCategory = 'course',
  folderLayout: FolderLayout = 'course',
): Promise<Course> {
  const db = await getDb();
  await ensureCategoryColumn(db);
  const trimmed = name.trim();
  const existingCourses = await getAllCourses();
  const existing = existingCourses.find(
    c => c.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (existing) {
    if (category === 'course' && existing.category !== 'course') {
      await db.executeSql(
        "UPDATE courses SET category = 'course', folder_layout = 'course' WHERE id = ?;",
        [existing.id],
      );
      return {...existing, category: 'course', folderLayout: 'course'};
    }
    if (
      trimmed.toLowerCase() === 'scan' &&
      existing.folderLayout !== 'normal'
    ) {
      await db.executeSql(
        "UPDATE courses SET folder_layout = 'normal' WHERE id = ?;",
        [existing.id],
      );
      return {...existing, folderLayout: 'normal'};
    }
    return existing;
  }

  const chosenColor = color || pickCourseColor(existingCourses.length);
  const now = Date.now();
  const [res] = await db.executeSql(
    'INSERT INTO courses (name, color, created_at, category, folder_layout) VALUES (?, ?, ?, ?, ?);',
    [trimmed, chosenColor, now, category, folderLayout],
  );

  return {
    id: res.insertId,
    name: trimmed,
    color: chosenColor,
    createdAt: now,
    category,
    folderLayout,
  };
}

export async function deleteCourse(courseId: number): Promise<void> {
  const db = await getDb();
  await db.executeSql('DELETE FROM courses WHERE id = ?;', [courseId]);
  await deleteCourseDirectory(courseId);
}

// ---------- Timetable ----------

export async function saveExtractedTimetable(
  extractedSlots: ExtractedSlot[],
): Promise<void> {
  const db = await getDb();

  // Anchor semester start date if not yet set
  await getOrInitSemesterStartDate();

  // Clear existing timetable slots (courses & saved resources stay intact)
  await db.executeSql('DELETE FROM timetable_slots;');

  const courseMap = new Map<string, number>();
  const existingCourses = await getAllCourses();
  for (const c of existingCourses) {
    courseMap.set(c.name.toLowerCase(), c.id);
  }

  let colorIndex = existingCourses.length;
  for (const slot of extractedSlots) {
    const cleanName = slot.courseName.trim();
    if (!cleanName) {
      continue;
    }
    const lower = cleanName.toLowerCase();
    let courseId = courseMap.get(lower);

    if (!courseId) {
      const created = await createCourse(
        cleanName,
        pickCourseColor(colorIndex++),
      );
      courseId = created.id;
      courseMap.set(lower, courseId);
    }

    const startMin = parseTimeToMinutes(slot.startTime);
    const endMin = Math.max(startMin + 15, parseTimeToMinutes(slot.endTime));

    await db.executeSql(
      `INSERT INTO timetable_slots (course_id, day_of_week, start_minutes, end_minutes, room)
       VALUES (?, ?, ?, ?, ?);`,
      [courseId, slot.dayOfWeek, startMin, endMin, slot.room.trim()],
    );
  }
}

export async function getAllTimetableSlots(): Promise<TimetableSlot[]> {
  const db = await getDb();
  const [res] = await db.executeSql(
    'SELECT id, course_id, day_of_week, start_minutes, end_minutes, room FROM timetable_slots ORDER BY day_of_week ASC, start_minutes ASC;',
  );
  const slots: TimetableSlot[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    slots.push({
      id: row.id,
      courseId: row.course_id,
      dayOfWeek: row.day_of_week,
      startMinutes: row.start_minutes,
      endMinutes: row.end_minutes,
      room: row.room ?? '',
    });
  }
  return slots;
}

export async function getTimetableSlotsWithCourse(): Promise<
  TimetableSlotWithCourse[]
> {
  const db = await getDb();
  const [res] = await db.executeSql(`
    SELECT
      t.id,
      t.course_id,
      t.day_of_week,
      t.start_minutes,
      t.end_minutes,
      t.room,
      c.name AS course_name,
      c.color AS course_color
    FROM timetable_slots t
    INNER JOIN courses c ON c.id = t.course_id
    ORDER BY t.day_of_week ASC, t.start_minutes ASC;
  `);

  const slots: TimetableSlotWithCourse[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    slots.push({
      id: row.id,
      courseId: row.course_id,
      dayOfWeek: row.day_of_week,
      startMinutes: row.start_minutes,
      endMinutes: row.end_minutes,
      room: row.room ?? '',
      courseName: row.course_name,
      courseColor: row.course_color,
    });
  }
  return slots;
}

export async function findClashingSlot(
  dayOfWeek: number,
  startMinutes: number,
  endMinutes: number,
  excludeSlotId?: number,
): Promise<TimetableSlotWithCourse | null> {
  const db = await getDb();
  const params: Array<number> = [dayOfWeek, endMinutes, startMinutes];
  const excludeClause = excludeSlotId !== undefined ? 'AND t.id != ?' : '';
  if (excludeSlotId !== undefined) {
    params.push(excludeSlotId);
  }
  const [res] = await db.executeSql(
    `SELECT
       t.id,
       t.course_id,
       t.day_of_week,
       t.start_minutes,
       t.end_minutes,
       t.room,
       c.name AS course_name,
       c.color AS course_color
     FROM timetable_slots t
     INNER JOIN courses c ON c.id = t.course_id
     WHERE t.day_of_week = ?
       AND t.start_minutes < ?
       AND t.end_minutes > ?
       ${excludeClause}
     ORDER BY t.start_minutes ASC
     LIMIT 1;`,
    params,
  );
  if (res.rows.length === 0) {
    return null;
  }
  const row = res.rows.item(0);
  return {
    id: row.id,
    courseId: row.course_id,
    dayOfWeek: row.day_of_week,
    startMinutes: row.start_minutes,
    endMinutes: row.end_minutes,
    room: row.room ?? '',
    courseName: row.course_name,
    courseColor: row.course_color,
  };
}

export type SlotMutationResult =
  | {ok: true; slotId: number}
  | {ok: false; clash: TimetableSlotWithCourse};

export async function addTimetableSlot(params: {
  courseId: number;
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  room?: string;
}): Promise<SlotMutationResult> {
  const clash = await findClashingSlot(
    params.dayOfWeek,
    params.startMinutes,
    params.endMinutes,
  );
  if (clash) {
    return {ok: false, clash};
  }
  const db = await getDb();
  const [res] = await db.executeSql(
    `INSERT INTO timetable_slots (course_id, day_of_week, start_minutes, end_minutes, room)
     VALUES (?, ?, ?, ?, ?);`,
    [
      params.courseId,
      params.dayOfWeek,
      params.startMinutes,
      params.endMinutes,
      (params.room ?? '').trim(),
    ],
  );
  return {ok: true, slotId: res.insertId};
}

export async function updateTimetableSlot(params: {
  slotId: number;
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  room?: string;
}): Promise<SlotMutationResult> {
  const clash = await findClashingSlot(
    params.dayOfWeek,
    params.startMinutes,
    params.endMinutes,
    params.slotId,
  );
  if (clash) {
    return {ok: false, clash};
  }
  const db = await getDb();
  await db.executeSql(
    `UPDATE timetable_slots
     SET day_of_week = ?, start_minutes = ?, end_minutes = ?, room = ?
     WHERE id = ?;`,
    [
      params.dayOfWeek,
      params.startMinutes,
      params.endMinutes,
      (params.room ?? '').trim(),
      params.slotId,
    ],
  );
  return {ok: true, slotId: params.slotId};
}

export async function deleteTimetableSlot(slotId: number): Promise<void> {
  const db = await getDb();
  await db.executeSql('DELETE FROM timetable_slots WHERE id = ?;', [slotId]);
}

// ---------- Resources (Photos + PDFs) ----------

export interface AddResourceParams {
  courseId: number;
  resourceType: ResourceType;
  title: string;
  weekNumber: number;
  weekLabel: string;
  dateKey: string;
  filePath: string;
  fileSize: number;
  caption?: string;
}

export async function addResource(
  params: AddResourceParams,
): Promise<CourseResource> {
  const db = await getDb();
  const now = Date.now();
  const caption = params.caption ?? '';

  const [res] = await db.executeSql(
    `INSERT INTO course_resources
      (course_id, resource_type, title, week_number, week_label, date_key, file_path, file_size, caption, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      params.courseId,
      params.resourceType,
      params.title,
      params.weekNumber,
      params.weekLabel,
      params.dateKey,
      params.filePath,
      params.fileSize,
      caption,
      now,
    ],
  );

  return {
    id: res.insertId,
    courseId: params.courseId,
    resourceType: params.resourceType,
    title: params.title,
    weekNumber: params.weekNumber,
    weekLabel: params.weekLabel,
    dateKey: params.dateKey,
    filePath: params.filePath,
    fileSize: params.fileSize,
    caption,
    createdAt: now,
  };
}

export async function deleteResource(resourceId: number): Promise<void> {
  const db = await getDb();
  const [res] = await db.executeSql(
    'SELECT file_path FROM course_resources WHERE id = ?;',
    [resourceId],
  );
  const filePath = res.rows.length > 0 ? String(res.rows.item(0).file_path) : null;
  await db.executeSql('DELETE FROM course_resources WHERE id = ?;', [
    resourceId,
  ]);
  if (filePath) {
    await deleteFileSafe(filePath);
  }
}

export async function createManualWeek(
  courseId: number,
  weekNumber: number,
  weekLabel?: string,
): Promise<void> {
  const db = await getDb();
  await ensureManualFoldersTables(db);
  const label = (weekLabel ?? '').trim() || `Week ${weekNumber}`;
  await db.executeSql(
    `INSERT OR IGNORE INTO manual_weeks (course_id, week_number, week_label, created_at)
     VALUES (?, ?, ?, ?);`,
    [courseId, weekNumber, label, Date.now()],
  );
}

export async function createManualDate(
  courseId: number,
  weekNumber: number,
  dateKey: string,
  weekLabel?: string,
): Promise<void> {
  const db = await getDb();
  await ensureManualFoldersTables(db);
  await createManualWeek(courseId, weekNumber, weekLabel);
  await db.executeSql(
    `INSERT OR IGNORE INTO manual_dates (course_id, week_number, date_key, created_at)
     VALUES (?, ?, ?, ?);`,
    [courseId, weekNumber, dateKey, Date.now()],
  );
}

export async function deleteWeekFolder(
  courseId: number,
  weekNumber: number,
): Promise<void> {
  const db = await getDb();
  await ensureManualFoldersTables(db);
  const [res] = await db.executeSql(
    'SELECT file_path FROM course_resources WHERE course_id = ? AND week_number = ?;',
    [courseId, weekNumber],
  );
  await db.executeSql(
    'DELETE FROM course_resources WHERE course_id = ? AND week_number = ?;',
    [courseId, weekNumber],
  );
  await db.executeSql(
    'DELETE FROM manual_dates WHERE course_id = ? AND week_number = ?;',
    [courseId, weekNumber],
  );
  await db.executeSql(
    'DELETE FROM manual_weeks WHERE course_id = ? AND week_number = ?;',
    [courseId, weekNumber],
  );
  await ensureGeneratedPdfsTable(db);
  await db.executeSql(
    "DELETE FROM generated_pdfs WHERE scope = 'week' AND course_id = ? AND week_number = ?;",
    [courseId, weekNumber],
  );
  for (let i = 0; i < res.rows.length; i++) {
    const filePath = String(res.rows.item(i).file_path ?? '');
    if (filePath) {
      await deleteFileSafe(filePath);
    }
  }
  await deleteWeekDirectory(courseId, weekNumber);
}

export async function deleteDateFolder(
  courseId: number,
  weekNumber: number,
  dateKey: string,
): Promise<void> {
  const db = await getDb();
  await ensureManualFoldersTables(db);
  const [res] = await db.executeSql(
    'SELECT file_path FROM course_resources WHERE course_id = ? AND week_number = ? AND date_key = ?;',
    [courseId, weekNumber, dateKey],
  );
  await db.executeSql(
    'DELETE FROM course_resources WHERE course_id = ? AND week_number = ? AND date_key = ?;',
    [courseId, weekNumber, dateKey],
  );
  await db.executeSql(
    'DELETE FROM manual_dates WHERE course_id = ? AND week_number = ? AND date_key = ?;',
    [courseId, weekNumber, dateKey],
  );
  for (let i = 0; i < res.rows.length; i++) {
    const filePath = String(res.rows.item(i).file_path ?? '');
    if (filePath) {
      await deleteFileSafe(filePath);
    }
  }
  await deleteDateDirectory(courseId, weekNumber, dateKey);
}

export async function updateResourceTitleAndCaption(
  resourceId: number,
  title: string,
  caption: string,
): Promise<void> {
  const db = await getDb();
  await db.executeSql(
    'UPDATE course_resources SET title = ?, caption = ? WHERE id = ?;',
    [title.trim(), caption.trim(), resourceId],
  );
}

export async function getWeeksForCourse(
  courseId: number,
): Promise<WeekFolderGroup[]> {
  const db = await getDb();
  await ensureManualFoldersTables(db);
  const [res] = await db.executeSql(
    `SELECT
       week_number,
       MAX(week_label) AS week_label,
       COUNT(DISTINCT date_key) AS date_count,
       SUM(CASE WHEN resource_type = 'image' THEN 1 ELSE 0 END) AS photo_count,
       SUM(CASE WHEN resource_type = 'pdf' THEN 1 ELSE 0 END) AS pdf_count,
       MAX(created_at) AS latest_at
     FROM course_resources
     WHERE course_id = ?
     GROUP BY week_number
     ORDER BY week_number DESC;`,
    [courseId],
  );

  const map = new Map<number, WeekFolderGroup>();
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    const wn = Number(row.week_number);
    map.set(wn, {
      weekNumber: wn,
      weekLabel: String(row.week_label),
      dateCount: Number(row.date_count) || 0,
      photoCount: Number(row.photo_count) || 0,
      pdfCount: Number(row.pdf_count) || 0,
      latestAt: Number(row.latest_at) || 0,
    });
  }

  const [manualRes] = await db.executeSql(
    `SELECT week_number, week_label, created_at
     FROM manual_weeks
     WHERE course_id = ?;`,
    [courseId],
  );
  for (let i = 0; i < manualRes.rows.length; i++) {
    const row = manualRes.rows.item(i);
    const wn = Number(row.week_number);
    if (!map.has(wn)) {
      map.set(wn, {
        weekNumber: wn,
        weekLabel: String(row.week_label),
        dateCount: 0,
        photoCount: 0,
        pdfCount: 0,
        latestAt: Number(row.created_at) || 0,
      });
    }
  }

  // Count distinct dates including empty manual date folders
  const [dateCountRes] = await db.executeSql(
    `SELECT week_number, COUNT(DISTINCT date_key) AS total_dates
     FROM (
       SELECT week_number, date_key FROM course_resources WHERE course_id = ?
       UNION
       SELECT week_number, date_key FROM manual_dates WHERE course_id = ?
     )
     GROUP BY week_number;`,
    [courseId, courseId],
  );
  for (let i = 0; i < dateCountRes.rows.length; i++) {
    const row = dateCountRes.rows.item(i);
    const wn = Number(row.week_number);
    const existing = map.get(wn);
    if (existing) {
      existing.dateCount = Number(row.total_dates) || existing.dateCount;
    }
  }

  return Array.from(map.values()).sort((a, b) => b.weekNumber - a.weekNumber);
}

export async function getDatesForWeek(
  courseId: number,
  weekNumber: number,
): Promise<DateFolderGroup[]> {
  const db = await getDb();
  await ensureManualFoldersTables(db);
  const [res] = await db.executeSql(
    `SELECT
       date_key,
       week_number,
       MAX(week_label) AS week_label,
       SUM(CASE WHEN resource_type = 'image' THEN 1 ELSE 0 END) AS photo_count,
       SUM(CASE WHEN resource_type = 'pdf' THEN 1 ELSE 0 END) AS pdf_count,
       MAX(CASE WHEN resource_type = 'image' THEN file_path ELSE NULL END) AS preview_image_path,
       MAX(created_at) AS latest_at
     FROM course_resources
     WHERE course_id = ? AND week_number = ?
     GROUP BY date_key
     ORDER BY date_key DESC;`,
    [courseId, weekNumber],
  );

  const map = new Map<string, DateFolderGroup>();
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    const dk = String(row.date_key);
    map.set(dk, {
      dateKey: dk,
      weekNumber: Number(row.week_number),
      weekLabel: String(row.week_label),
      photoCount: Number(row.photo_count) || 0,
      pdfCount: Number(row.pdf_count) || 0,
      previewImagePath: row.preview_image_path
        ? String(row.preview_image_path)
        : null,
      latestAt: Number(row.latest_at) || 0,
    });
  }

  const [manualRes] = await db.executeSql(
    `SELECT date_key, created_at
     FROM manual_dates
     WHERE course_id = ? AND week_number = ?;`,
    [courseId, weekNumber],
  );
  for (let i = 0; i < manualRes.rows.length; i++) {
    const row = manualRes.rows.item(i);
    const dk = String(row.date_key);
    if (!map.has(dk)) {
      map.set(dk, {
        dateKey: dk,
        weekNumber,
        weekLabel: `Week ${weekNumber}`,
        photoCount: 0,
        pdfCount: 0,
        previewImagePath: null,
        latestAt: Number(row.created_at) || 0,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey),
  );
}

function mapResourceRows(rows: {
  length: number;
  item: (index: number) => any;
}): CourseResource[] {
  const items: CourseResource[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows.item(i);
    items.push({
      id: row.id,
      courseId: row.course_id,
      resourceType: row.resource_type as ResourceType,
      title: row.title,
      weekNumber: Number(row.week_number),
      weekLabel: row.week_label,
      dateKey: row.date_key,
      filePath: row.file_path,
      fileSize: Number(row.file_size) || 0,
      caption: row.caption ?? '',
      createdAt: Number(row.created_at),
    });
  }
  return items;
}

export async function getResourcesForDate(
  courseId: number,
  dateKey: string,
): Promise<CourseResource[]> {
  const db = await getDb();
  const [res] = await db.executeSql(
    `SELECT * FROM course_resources
     WHERE course_id = ? AND date_key = ?
     ORDER BY created_at ASC;`,
    [courseId, dateKey],
  );
  return mapResourceRows(res.rows);
}

export async function getResourcesForWeek(
  courseId: number,
  weekNumber: number,
): Promise<CourseResource[]> {
  const db = await getDb();
  const [res] = await db.executeSql(
    `SELECT * FROM course_resources
     WHERE course_id = ? AND week_number = ?
     ORDER BY date_key ASC, created_at ASC;`,
    [courseId, weekNumber],
  );
  return mapResourceRows(res.rows);
}

export async function getResourcesForCourse(
  courseId: number,
): Promise<CourseResource[]> {
  const db = await getDb();
  const [res] = await db.executeSql(
    `SELECT * FROM course_resources
     WHERE course_id = ?
     ORDER BY week_number ASC, date_key ASC, created_at ASC;`,
    [courseId],
  );
  return mapResourceRows(res.rows);
}

// ---------- Attendance ----------

async function ensureAttendanceTable(db: SQLiteDatabase): Promise<void> {
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS attendance_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slot_id INTEGER NOT NULL,
      course_id INTEGER NOT NULL,
      date_key TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(slot_id, date_key),
      FOREIGN KEY (slot_id) REFERENCES timetable_slots(id) ON DELETE CASCADE,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
}

export async function toggleAttendance(
  slotId: number,
  courseId: number,
  dateKey: string,
): Promise<boolean> {
  const db = await getDb();
  await ensureAttendanceTable(db);
  const [existing] = await db.executeSql(
    'SELECT id FROM attendance_logs WHERE slot_id = ? AND date_key = ?;',
    [slotId, dateKey],
  );
  if (existing.rows.length > 0) {
    await db.executeSql(
      'DELETE FROM attendance_logs WHERE slot_id = ? AND date_key = ?;',
      [slotId, dateKey],
    );
    return false;
  }
  await db.executeSql(
    'INSERT INTO attendance_logs (slot_id, course_id, date_key, created_at) VALUES (?, ?, ?, ?);',
    [slotId, courseId, dateKey, Date.now()],
  );
  return true;
}

export async function getAttendedSlotIdsForDate(
  dateKey: string,
): Promise<number[]> {
  const db = await getDb();
  await ensureAttendanceTable(db);
  const [res] = await db.executeSql(
    'SELECT slot_id FROM attendance_logs WHERE date_key = ?;',
    [dateKey],
  );
  const ids: number[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    ids.push(Number(res.rows.item(i).slot_id));
  }
  return ids;
}

export async function getAttendanceCountsByCourse(): Promise<
  Record<number, number>
> {
  const db = await getDb();
  await ensureAttendanceTable(db);
  const [res] = await db.executeSql(
    'SELECT course_id, COUNT(*) AS total FROM attendance_logs GROUP BY course_id;',
  );
  const counts: Record<number, number> = {};
  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    counts[Number(row.course_id)] = Number(row.total) || 0;
  }
  return counts;
}

export interface CourseAttendanceSummary {
  attendedCount: number;
  lastAttendedDate: string | null;
}

export async function setAttendanceForSlots(
  slotIds: number[],
  courseId: number,
  dateKey: string,
  present: boolean,
): Promise<void> {
  const db = await getDb();
  await ensureAttendanceTable(db);
  for (const slotId of slotIds) {
    if (present) {
      await db.executeSql(
        'INSERT OR IGNORE INTO attendance_logs (slot_id, course_id, date_key, created_at) VALUES (?, ?, ?, ?);',
        [slotId, courseId, dateKey, Date.now()],
      );
    } else {
      await db.executeSql(
        'DELETE FROM attendance_logs WHERE slot_id = ? AND date_key = ?;',
        [slotId, dateKey],
      );
    }
  }
}

export async function getAttendanceSummaryByCourse(
  startDateKey?: string,
  endDateKey?: string,
): Promise<Record<number, CourseAttendanceSummary>> {
  const db = await getDb();
  await ensureAttendanceTable(db);

  // Map each slot_id to its merged consecutive session index so back-to-back
  // slots of the same course on the same day always count as 1 attended class.
  const allSlots = await getAllTimetableSlots();
  const sessions = groupConsecutiveSlots(allSlots);
  const slotToSession = new Map<number, number>();
  sessions.forEach((session, idx) => {
    session.slotIds.forEach(id => slotToSession.set(id, idx));
  });

  const [res] =
    startDateKey && endDateKey
      ? await db.executeSql(
          `SELECT slot_id, course_id, date_key
           FROM attendance_logs
           WHERE date_key >= ? AND date_key <= ?;`,
          [startDateKey, endDateKey],
        )
      : await db.executeSql(
          'SELECT slot_id, course_id, date_key FROM attendance_logs;',
        );

  const seenPerCourse = new Map<number, Set<string>>();
  const lastDatePerCourse = new Map<number, string>();

  for (let i = 0; i < res.rows.length; i++) {
    const row = res.rows.item(i);
    const slotId = Number(row.slot_id);
    const courseId = Number(row.course_id);
    const dateKey = String(row.date_key);
    const sessionIdx = slotToSession.get(slotId) ?? slotId;
    const dedupeKey = `${dateKey}_${sessionIdx}`;

    let set = seenPerCourse.get(courseId);
    if (!set) {
      set = new Set<string>();
      seenPerCourse.set(courseId, set);
    }
    set.add(dedupeKey);

    const prevLast = lastDatePerCourse.get(courseId);
    if (!prevLast || dateKey > prevLast) {
      lastDatePerCourse.set(courseId, dateKey);
    }
  }

  const summary: Record<number, CourseAttendanceSummary> = {};
  seenPerCourse.forEach((set, courseId) => {
    summary[courseId] = {
      attendedCount: set.size,
      lastAttendedDate: lastDatePerCourse.get(courseId) ?? null,
    };
  });
  return summary;
}

// ---------- Daily LaTeX Summaries ----------

async function ensureDailySummariesTable(db: SQLiteDatabase): Promise<void> {
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS daily_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      date_key TEXT NOT NULL,
      latex_content TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(course_id, date_key),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
}

export async function getDailySummary(
  courseId: number,
  dateKey: string,
): Promise<string | null> {
  const db = await getDb();
  await ensureDailySummariesTable(db);
  const [res] = await db.executeSql(
    'SELECT latex_content FROM daily_summaries WHERE course_id = ? AND date_key = ?;',
    [courseId, dateKey],
  );
  if (res.rows.length === 0) {
    return null;
  }
  return String(res.rows.item(0).latex_content);
}

export async function saveDailySummary(
  courseId: number,
  dateKey: string,
  latexContent: string,
): Promise<void> {
  const db = await getDb();
  await ensureDailySummariesTable(db);
  await db.executeSql(
    `INSERT OR REPLACE INTO daily_summaries (course_id, date_key, latex_content, updated_at)
     VALUES (?, ?, ?, ?);`,
    [courseId, dateKey, latexContent, Date.now()],
  );
}

// ---------- Saved Generated PDFs (Course & Week folders) ----------

export interface SavedGeneratedPdf {
  id: number;
  scope: 'course' | 'week';
  courseId: number;
  weekNumber: number | null;
  title: string;
  filePath: string;
  fileSize: number;
  createdAt: number;
}

async function ensureGeneratedPdfsTable(db: SQLiteDatabase): Promise<void> {
  await db.executeSql(`
    CREATE TABLE IF NOT EXISTS generated_pdfs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope TEXT NOT NULL,
      course_id INTEGER NOT NULL,
      week_number INTEGER,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
    );
  `);
}

export async function saveGeneratedPdf(params: {
  scope: 'course' | 'week';
  courseId: number;
  weekNumber?: number | null;
  title: string;
  filePath: string;
  fileSize: number;
}): Promise<SavedGeneratedPdf> {
  const db = await getDb();
  await ensureGeneratedPdfsTable(db);
  const now = Date.now();
  const weekNum = params.weekNumber ?? null;
  const [res] = await db.executeSql(
    `INSERT INTO generated_pdfs (scope, course_id, week_number, title, file_path, file_size, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?);`,
    [
      params.scope,
      params.courseId,
      weekNum,
      params.title,
      params.filePath,
      params.fileSize,
      now,
    ],
  );
  return {
    id: res.insertId,
    scope: params.scope,
    courseId: params.courseId,
    weekNumber: weekNum,
    title: params.title,
    filePath: params.filePath,
    fileSize: params.fileSize,
    createdAt: now,
  };
}

export async function getGeneratedPdfsForCourse(
  courseId: number,
): Promise<SavedGeneratedPdf[]> {
  const db = await getDb();
  await ensureGeneratedPdfsTable(db);
  const [res] = await db.executeSql(
    `SELECT * FROM generated_pdfs
     WHERE scope = 'course' AND course_id = ?
     ORDER BY created_at DESC;`,
    [courseId],
  );
  const items: SavedGeneratedPdf[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    const r = res.rows.item(i);
    items.push({
      id: r.id,
      scope: 'course',
      courseId: r.course_id,
      weekNumber: null,
      title: r.title,
      filePath: r.file_path,
      fileSize: Number(r.file_size) || 0,
      createdAt: Number(r.created_at) || 0,
    });
  }
  return items;
}

export async function getGeneratedPdfsForWeek(
  courseId: number,
  weekNumber: number,
): Promise<SavedGeneratedPdf[]> {
  const db = await getDb();
  await ensureGeneratedPdfsTable(db);
  const [res] = await db.executeSql(
    `SELECT * FROM generated_pdfs
     WHERE scope = 'week' AND course_id = ? AND week_number = ?
     ORDER BY created_at DESC;`,
    [courseId, weekNumber],
  );
  const items: SavedGeneratedPdf[] = [];
  for (let i = 0; i < res.rows.length; i++) {
    const r = res.rows.item(i);
    items.push({
      id: r.id,
      scope: 'week',
      courseId: r.course_id,
      weekNumber: Number(r.week_number),
      title: r.title,
      filePath: r.file_path,
      fileSize: Number(r.file_size) || 0,
      createdAt: Number(r.created_at) || 0,
    });
  }
  return items;
}

export async function deleteGeneratedPdf(id: number): Promise<void> {
  const db = await getDb();
  await ensureGeneratedPdfsTable(db);
  const [res] = await db.executeSql(
    'SELECT file_path FROM generated_pdfs WHERE id = ?;',
    [id],
  );
  const filePath =
    res.rows.length > 0 ? String(res.rows.item(0).file_path) : null;
  await db.executeSql('DELETE FROM generated_pdfs WHERE id = ?;', [id]);
  if (filePath) {
    await deleteFileSafe(filePath);
  }
}
