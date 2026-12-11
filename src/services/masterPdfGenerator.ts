import {Buffer} from 'buffer';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import RNFS from 'react-native-fs';
import Share from 'react-native-share';
import {CourseResource} from '../types/models';
import {formatDateKeyFriendly} from '../utils/dateWeekUtils';
import {ensureExportsDir} from './folderStorage';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const PAGE_MARGIN = 36;

export interface MasterPdfResult {
  filePath: string;
  fileSize: number;
  totalPages: number;
  skippedFiles: string[];
}

function sanitizePdfFilename(label: string): string {
  return label
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function isPngBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

/**
 * Merges a chronological list of mixed CourseResources (both JPEG/PNG photos
 * AND imported PDF documents) into a single Master PDF with section divider pages.
 */
export async function generateMasterPdf(params: {
  title: string;
  subtitle: string;
  resources: CourseResource[];
  outputDir?: string;
}): Promise<MasterPdfResult> {
  const {title, subtitle, resources, outputDir} = params;

  if (resources.length === 0) {
    throw new Error('There are no photos or PDFs in this folder to export.');
  }

  const masterDoc = await PDFDocument.create();
  const fontBold = await masterDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await masterDoc.embedFont(StandardFonts.Helvetica);

  // Cover page
  const coverPage = masterDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  coverPage.drawRectangle({
    x: 0,
    y: A4_HEIGHT - 160,
    width: A4_WIDTH,
    height: 160,
    color: rgb(0.31, 0.27, 0.9),
  });

  coverPage.drawText('LECTURESNAP MASTER PDF', {
    x: PAGE_MARGIN,
    y: A4_HEIGHT - 64,
    size: 11,
    font: fontBold,
    color: rgb(0.85, 0.87, 1),
  });

  coverPage.drawText(title.slice(0, 48), {
    x: PAGE_MARGIN,
    y: A4_HEIGHT - 104,
    size: 24,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  coverPage.drawText(subtitle.slice(0, 72), {
    x: PAGE_MARGIN,
    y: A4_HEIGHT - 134,
    size: 13,
    font: fontRegular,
    color: rgb(0.92, 0.94, 1),
  });

  const photoCount = resources.filter(r => r.resourceType === 'image').length;
  const pdfCount = resources.filter(r => r.resourceType === 'pdf').length;

  coverPage.drawText(`Included Resources`, {
    x: PAGE_MARGIN,
    y: A4_HEIGHT - 220,
    size: 15,
    font: fontBold,
    color: rgb(0.1, 0.12, 0.18),
  });

  coverPage.drawText(
    `${photoCount} ${photoCount === 1 ? 'Photo' : 'Photos'}   •   ${pdfCount} Imported ${
      pdfCount === 1 ? 'PDF' : 'PDFs'
    }`,
    {
      x: PAGE_MARGIN,
      y: A4_HEIGHT - 246,
      size: 12,
      font: fontRegular,
      color: rgb(0.32, 0.36, 0.44),
    },
  );

  const skippedFiles: string[] = [];
  let lastWeekNumber = -1;
  let lastDateKey = '';

  for (const item of resources) {
    // Insert a clean section header whenever Week or Date changes
    if (item.weekNumber !== lastWeekNumber || item.dateKey !== lastDateKey) {
      const divider = masterDoc.addPage([A4_WIDTH, A4_HEIGHT]);
      divider.drawText(item.weekLabel, {
        x: PAGE_MARGIN,
        y: A4_HEIGHT / 2 + 24,
        size: 14,
        font: fontBold,
        color: rgb(0.31, 0.27, 0.9),
      });
      divider.drawText(formatDateKeyFriendly(item.dateKey), {
        x: PAGE_MARGIN,
        y: A4_HEIGHT / 2 - 12,
        size: 26,
        font: fontBold,
        color: rgb(0.08, 0.1, 0.15),
      });
      divider.drawText(item.dateKey, {
        x: PAGE_MARGIN,
        y: A4_HEIGHT / 2 - 38,
        size: 12,
        font: fontRegular,
        color: rgb(0.42, 0.46, 0.54),
      });
      lastWeekNumber = item.weekNumber;
      lastDateKey = item.dateKey;
    }

    try {
      const exists = await RNFS.exists(item.filePath);
      if (!exists) {
        skippedFiles.push(`${item.title} (file missing)`);
        continue;
      }

      const base64Data = await RNFS.readFile(item.filePath, 'base64');
      const rawBytes = Uint8Array.from(Buffer.from(base64Data, 'base64'));

      if (item.resourceType === 'image') {
        const embeddedImg = isPngBytes(rawBytes)
          ? await masterDoc.embedPng(rawBytes)
          : await masterDoc.embedJpg(rawBytes);

        const page = masterDoc.addPage([A4_WIDTH, A4_HEIGHT]);
        const headerHeight = 34;
        const footerHeight = item.caption ? 44 : 24;
        const availW = A4_WIDTH - PAGE_MARGIN * 2;
        const availH = A4_HEIGHT - PAGE_MARGIN * 2 - headerHeight - footerHeight;

        const scale = Math.min(
          availW / embeddedImg.width,
          availH / embeddedImg.height,
        );
        const drawW = embeddedImg.width * scale;
        const drawH = embeddedImg.height * scale;

        const drawX = (A4_WIDTH - drawW) / 2;
        const drawY =
          PAGE_MARGIN + footerHeight + (availH - drawH) / 2;

        page.drawText(
          `${item.title.slice(0, 64)}  (${formatDateKeyFriendly(item.dateKey)})`,
          {
            x: PAGE_MARGIN,
            y: A4_HEIGHT - PAGE_MARGIN - 12,
            size: 10,
            font: fontBold,
            color: rgb(0.25, 0.28, 0.35),
          },
        );

        page.drawImage(embeddedImg, {
          x: drawX,
          y: drawY,
          width: drawW,
          height: drawH,
        });

        if (item.caption) {
          page.drawText(item.caption.slice(0, 95), {
            x: PAGE_MARGIN,
            y: PAGE_MARGIN + 10,
            size: 10,
            font: fontRegular,
            color: rgb(0.2, 0.23, 0.3),
          });
        }
      } else {
        // Imported PDF: copy all original pages directly into the Master PDF
        const importedDoc = await PDFDocument.load(rawBytes, {
          ignoreEncryption: false,
        });
        const pageIndices = importedDoc.getPageIndices();
        const copiedPages = await masterDoc.copyPages(importedDoc, pageIndices);
        copiedPages.forEach(p => masterDoc.addPage(p));
      }
    } catch {
      skippedFiles.push(item.title);
    }
  }

  const outBytes = await masterDoc.save();
  const outBase64 = Buffer.from(outBytes).toString('base64');

  let targetDir: string;
  if (outputDir) {
    await RNFS.mkdir(outputDir);
    targetDir = outputDir;
  } else {
    targetDir = await ensureExportsDir();
  }
  const safeName = sanitizePdfFilename(`${title}_${Date.now()}`);
  const outPath = `${targetDir}/${safeName}.pdf`;
  await RNFS.writeFile(outPath, outBase64, 'base64');

  return {
    filePath: outPath,
    fileSize: outBytes.length,
    totalPages: masterDoc.getPageCount(),
    skippedFiles,
  };
}

export async function sharePdfFile(
  filePath: string,
  title: string,
): Promise<void> {
  await Share.open({
    title,
    url: filePath.startsWith('file://') ? filePath : `file://${filePath}`,
    type: 'application/pdf',
    failOnCancel: false,
  });
}
