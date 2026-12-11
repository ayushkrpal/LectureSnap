import {Buffer} from 'buffer';
import {
  clip,
  degrees,
  endPath,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
} from 'pdf-lib';
import RNFS from 'react-native-fs';
import {
  addResource,
  createCourse,
  getOrInitSemesterStartDate,
  getResourcesForCourse,
} from '../db/database';
import {CourseResource} from '../types/models';
import {computeWeekInfo} from '../utils/dateWeekUtils';
import {getDateFolderPath} from './folderStorage';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 24;

export interface PageCrop {
  /** Fraction cropped off each edge (0 to 0.42) */
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ScannedPage {
  id: string;
  uri: string;
  crop: PageCrop;
  rotation: 0 | 90 | 180 | 270;
}

export interface ScannedPdfResult {
  filePath: string;
  fileSize: number;
  title: string;
  pageCount: number;
}

export const CAMSCANNER_FOLDER_NAME = 'CamScanner';

function isPngBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
}

export async function getCamScannerFolder() {
  return createCourse(CAMSCANNER_FOLDER_NAME, '#48A6A0', 'other', 'normal');
}

export async function getCamScannerPdfs(): Promise<CourseResource[]> {
  const folder = await getCamScannerFolder();
  const all = await getResourcesForCourse(folder.id);
  return all.filter(r => r.resourceType === 'pdf').reverse();
}

/**
 * Compiles collected & cropped scanned pages into an A4 PDF and saves it
 * permanently inside the CamScanner folder (under Others -> CamScanner).
 */
export async function generateScannedPdf(params: {
  title: string;
  pages: ScannedPage[];
}): Promise<ScannedPdfResult> {
  const {title, pages} = params;
  if (pages.length === 0) {
    throw new Error('Add at least one scanned page before generating a PDF.');
  }

  const pdfDoc = await PDFDocument.create();

  for (const item of pages) {
    const normalizedPath = item.uri.startsWith('file://')
      ? item.uri.replace('file://', '')
      : item.uri;
    const base64 = await RNFS.readFile(normalizedPath, 'base64');
    const rawBytes = Uint8Array.from(Buffer.from(base64, 'base64'));

    const embedded = isPngBytes(rawBytes)
      ? await pdfDoc.embedPng(rawBytes)
      : await pdfDoc.embedJpg(rawBytes);

    const imgW = embedded.width;
    const imgH = embedded.height;

    const cropLeft = Math.max(0, Math.min(0.42, item.crop.left));
    const cropRight = Math.max(0, Math.min(0.42, item.crop.right));
    const cropTop = Math.max(0, Math.min(0.42, item.crop.top));
    const cropBottom = Math.max(0, Math.min(0.42, item.crop.bottom));

    const visFracW = Math.max(0.15, 1 - cropLeft - cropRight);
    const visFracH = Math.max(0.15, 1 - cropTop - cropBottom);

    const visW = imgW * visFracW;
    const visH = imgH * visFracH;

    const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    // Crisp white paper background
    page.drawRectangle({
      x: 0,
      y: 0,
      width: A4_WIDTH,
      height: A4_HEIGHT,
      color: rgb(1, 1, 1),
    });

    const maxW = A4_WIDTH - PAGE_MARGIN * 2;
    const maxH = A4_HEIGHT - PAGE_MARGIN * 2;
    const scale = Math.min(maxW / visW, maxH / visH);

    const drawVisW = visW * scale;
    const drawVisH = visH * scale;
    const boxX = (A4_WIDTH - drawVisW) / 2;
    const boxY = (A4_HEIGHT - drawVisH) / 2;

    const fullDrawW = imgW * scale;
    const fullDrawH = imgH * scale;
    const imgX = boxX - cropLeft * fullDrawW;
    const imgY = boxY - cropBottom * fullDrawH;

    // Clip strictly to the cropped bounding box and draw the full-res image inside
    page.pushOperators(
      pushGraphicsState(),
      rectangle(boxX, boxY, drawVisW, drawVisH),
      clip(),
      endPath(),
    );
    page.drawImage(embedded, {
      x: imgX,
      y: imgY,
      width: fullDrawW,
      height: fullDrawH,
    });
    page.pushOperators(popGraphicsState());

    if (item.rotation !== 0) {
      page.setRotation(degrees(item.rotation));
    }
  }

  const outBytes = await pdfDoc.save();
  const outBase64 = Buffer.from(outBytes).toString('base64');

  const camFolder = await getCamScannerFolder();
  const semStart = await getOrInitSemesterStartDate();
  const weekInfo = computeWeekInfo(new Date(), semStart);
  const targetDir = getDateFolderPath(
    camFolder.id,
    weekInfo.weekNumber,
    weekInfo.dateKey,
  );
  await RNFS.mkdir(targetDir);

  const cleanTitle = title.trim() || `Scan — ${weekInfo.dateKey}`;
  const outPath = `${targetDir}/${sanitizeFilename(cleanTitle)}_${Date.now()}.pdf`;
  await RNFS.writeFile(outPath, outBase64, 'base64');

  await addResource({
    courseId: camFolder.id,
    resourceType: 'pdf',
    title: cleanTitle,
    weekNumber: weekInfo.weekNumber,
    weekLabel: weekInfo.weekLabel,
    dateKey: weekInfo.dateKey,
    filePath: outPath,
    fileSize: outBytes.length,
    caption: `Scanned document (${pages.length} ${
      pages.length === 1 ? 'page' : 'pages'
    })`,
  });

  return {
    filePath: outPath,
    fileSize: outBytes.length,
    title: cleanTitle,
    pageCount: pages.length,
  };
}
