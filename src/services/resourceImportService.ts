import {launchImageLibrary} from 'react-native-image-picker';
import {pick, types as docTypes} from '@react-native-documents/picker';
import {addResource, getOrInitSemesterStartDate} from '../db/database';
import {CourseResource} from '../types/models';
import {
  computeWeekInfo,
  formatTimeFromTimestamp,
} from '../utils/dateWeekUtils';
import {saveResourceFile} from './folderStorage';

export interface PendingImportItem {
  uri: string;
  resourceType: 'image' | 'pdf';
  originalName: string;
}

/** Opens the system gallery with multi-select enabled */
export async function pickImagesFromGallery(): Promise<PendingImportItem[]> {
  const result = await launchImageLibrary({
    mediaType: 'photo',
    selectionLimit: 0, // 0 = unlimited multi-select
    quality: 0.9,
  });

  if (result.didCancel || !result.assets || result.assets.length === 0) {
    return [];
  }

  return result.assets
    .filter(a => Boolean(a.uri))
    .map((asset, idx) => ({
      uri: asset.uri!,
      resourceType: 'image' as const,
      originalName: asset.fileName || `photo_${Date.now()}_${idx}.jpg`,
    }));
}

/** Opens the Android document picker filtered to PDFs (WhatsApp, Downloads, Files) */
export async function pickPdfsFromDevice(): Promise<PendingImportItem[]> {
  try {
    const results = await pick({
      type: [docTypes.pdf],
      allowMultiSelection: true,
    });

    return results
      .filter(doc => Boolean(doc.uri))
      .map(doc => ({
        uri: doc.uri,
        resourceType: 'pdf' as const,
        originalName: doc.name || `Document_${Date.now()}.pdf`,
      }));
  } catch (err: any) {
    // User cancelled picker
    if (
      err?.code === 'OPERATION_CANCELED' ||
      String(err?.message ?? '')
        .toLowerCase()
        .includes('cancel')
    ) {
      return [];
    }
    throw err;
  }
}

/**
 * Saves one or more pending photos/PDFs into the specified Course -> Week -> Date folder.
 * If `overrideTarget` is not supplied, automatically computes the current Week & Date.
 */
export async function savePendingItemsToCourse(params: {
  courseId: number;
  items: PendingImportItem[];
  overrideTarget?: {
    weekNumber: number;
    weekLabel: string;
    dateKey: string;
  };
}): Promise<CourseResource[]> {
  const {courseId, items, overrideTarget} = params;
  if (items.length === 0) {
    return [];
  }

  let weekNumber: number;
  let weekLabel: string;
  let dateKey: string;

  if (overrideTarget) {
    weekNumber = overrideTarget.weekNumber;
    weekLabel = overrideTarget.weekLabel;
    dateKey = overrideTarget.dateKey;
  } else {
    const semesterStart = await getOrInitSemesterStartDate();
    const info = computeWeekInfo(new Date(), semesterStart);
    weekNumber = info.weekNumber;
    weekLabel = info.weekLabel;
    dateKey = info.dateKey;
  }

  const savedResources: CourseResource[] = [];

  for (const item of items) {
    const saved = await saveResourceFile({
      sourceUri: item.uri,
      courseId,
      weekNumber,
      dateKey,
      resourceType: item.resourceType,
      originalName: item.originalName,
    });

    const displayTitle =
      item.resourceType === 'pdf'
        ? item.originalName.replace(/\.pdf$/i, '')
        : `Photo — ${formatTimeFromTimestamp(Date.now())}`;

    const record = await addResource({
      courseId,
      resourceType: item.resourceType,
      title: displayTitle,
      weekNumber,
      weekLabel,
      dateKey,
      filePath: saved.filePath,
      fileSize: saved.fileSize,
    });

    savedResources.push(record);
  }

  return savedResources;
}
