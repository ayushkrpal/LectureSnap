import RNFS from 'react-native-fs';
import {ResourceType} from '../types/models';

const ROOT_DIR = `${RNFS.DocumentDirectoryPath}/lecturesnap`;
const COURSES_DIR = `${ROOT_DIR}/courses`;
const EXPORTS_DIR = `${RNFS.CachesDirectoryPath}/lecturesnap_exports`;

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
}

export function getCourseFolderPath(courseId: number): string {
  return `${COURSES_DIR}/course_${courseId}`;
}

export function getWeekFolderPath(
  courseId: number,
  weekNumber: number,
): string {
  return `${COURSES_DIR}/course_${courseId}/week_${weekNumber}`;
}

export function getDateFolderPath(
  courseId: number,
  weekNumber: number,
  dateKey: string,
): string {
  return `${COURSES_DIR}/course_${courseId}/week_${weekNumber}/${dateKey}`;
}

export async function ensureExportsDir(): Promise<string> {
  const exists = await RNFS.exists(EXPORTS_DIR);
  if (!exists) {
    await RNFS.mkdir(EXPORTS_DIR);
  }
  return EXPORTS_DIR;
}

export interface SaveResourceFileParams {
  sourceUri: string;
  courseId: number;
  weekNumber: number;
  dateKey: string;
  resourceType: ResourceType;
  originalName?: string;
}

export interface SavedFileResult {
  filePath: string;
  fileSize: number;
}

/**
 * Copies a captured photo, gallery photo, or imported PDF into the app-private
 * folder hierarchy: courses/course_<id>/week_<n>/<YYYY-MM-DD>/<filename>
 */
export async function saveResourceFile(
  params: SaveResourceFileParams,
): Promise<SavedFileResult> {
  const {sourceUri, courseId, weekNumber, dateKey, resourceType, originalName} =
    params;

  const targetDir = getDateFolderPath(courseId, weekNumber, dateKey);
  await RNFS.mkdir(targetDir);

  const ext = resourceType === 'pdf' ? 'pdf' : 'jpg';
  const baseName = originalName
    ? sanitizeFilename(originalName)
    : `${resourceType === 'pdf' ? 'doc' : 'snap'}_${Date.now()}.${ext}`;
  const finalName = baseName.toLowerCase().endsWith(`.${ext}`)
    ? `${Date.now()}_${baseName}`
    : `${Date.now()}_${baseName}.${ext}`;

  const destPath = `${targetDir}/${finalName}`;

  const normalizedSource = sourceUri.startsWith('file://')
    ? sourceUri.replace('file://', '')
    : sourceUri;

  if (sourceUri.startsWith('content://')) {
    await RNFS.copyFile(sourceUri, destPath);
  } else {
    await RNFS.copyFile(normalizedSource, destPath);
  }

  let fileSize = 0;
  try {
    const stat = await RNFS.stat(destPath);
    fileSize = Number(stat.size) || 0;
  } catch {
    fileSize = 0;
  }

  return {filePath: destPath, fileSize};
}

export async function deleteFileSafe(filePath: string): Promise<void> {
  try {
    const exists = await RNFS.exists(filePath);
    if (exists) {
      await RNFS.unlink(filePath);
    }
  } catch {
    // Ignore missing/already removed files
  }
}

export async function deleteCourseDirectory(courseId: number): Promise<void> {
  try {
    const dir = `${COURSES_DIR}/course_${courseId}`;
    const exists = await RNFS.exists(dir);
    if (exists) {
      await RNFS.unlink(dir);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function deleteWeekDirectory(
  courseId: number,
  weekNumber: number,
): Promise<void> {
  try {
    const dir = `${COURSES_DIR}/course_${courseId}/week_${weekNumber}`;
    const exists = await RNFS.exists(dir);
    if (exists) {
      await RNFS.unlink(dir);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function deleteDateDirectory(
  courseId: number,
  weekNumber: number,
  dateKey: string,
): Promise<void> {
  try {
    const dir = getDateFolderPath(courseId, weekNumber, dateKey);
    const exists = await RNFS.exists(dir);
    if (exists) {
      await RNFS.unlink(dir);
    }
  } catch {
    // Ignore cleanup errors
  }
}
