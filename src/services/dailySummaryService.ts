import {Buffer} from 'buffer';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  PDFFont,
  PDFName,
  PDFPage,
  PDFRawStream,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import RNFS from 'react-native-fs';
import {CourseResource} from '../types/models';
import {getDateFolderPath} from './folderStorage';
import {AiKeys} from './geminiRoutineService';

const GEMINI_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
];
const geminiEndpoint = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_PREFERRED = [
  'qwen/qwen3.8-27b',
  'meta-models/muse-spark-open',
  'meta-llama/llama-4-scout-17b-16e-instruct',
];
const GROQ_VISION_PATTERN =
  /vision|-vl|scout|maverick|qwen3\.|muse|gemma-3|llama-4/i;

const MAX_FILE_BYTES = 12 * 1024 * 1024;

// A4 portrait dimensions in PDF points
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN_X = 64;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 58;
const CONTENT_WIDTH = A4_WIDTH - MARGIN_X * 2;

interface LoadedAttachment {
  resource: CourseResource;
  mimeType: string;
  base64: string;
  extractedText?: string;
}

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === 'n') {
        out += '\n';
      } else if (next === 'r') {
        out += '\r';
      } else if (next === 't') {
        out += '\t';
      } else if (next === '(' || next === ')' || next === '\\') {
        out += next;
      } else if (next >= '0' && next <= '7') {
        let oct = next;
        while (
          oct.length < 3 &&
          i + 1 < raw.length &&
          raw[i + 1] >= '0' &&
          raw[i + 1] <= '7'
        ) {
          oct += raw[++i];
        }
        out += String.fromCharCode(parseInt(oct, 8));
      } else {
        out += next;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function extractTextFromContentStream(streamText: string): string {
  const chunks: string[] = [];
  let i = 0;
  const len = streamText.length;

  while (i < len) {
    const ch = streamText[i];
    // Literal string (...)
    if (ch === '(') {
      let depth = 1;
      let start = i + 1;
      i++;
      while (i < len && depth > 0) {
        if (streamText[i] === '\\') {
          i += 2;
          continue;
        }
        if (streamText[i] === '(') {
          depth++;
        } else if (streamText[i] === ')') {
          depth--;
        }
        i++;
      }
      const rawStr = streamText.slice(start, i - 1);
      // Look ahead briefly to confirm this string is followed by a text operator or array
      const lookahead = streamText.slice(i, i + 16).trimStart();
      if (
        lookahead.startsWith('Tj') ||
        lookahead.startsWith("'") ||
        lookahead.startsWith('"') ||
        lookahead.startsWith(']') ||
        /^-?\d/.test(lookahead) ||
        lookahead.startsWith('(')
      ) {
        const decoded = decodePdfLiteralString(rawStr);
        if (decoded) {
          chunks.push(decoded);
        }
      }
      continue;
    }

    // Newline hints on PDF text positioning operators
    if (
      (ch === 'T' &&
        (streamText[i + 1] === 'd' ||
          streamText[i + 1] === 'D' ||
          streamText[i + 1] === '*')) ||
      (ch === 'E' && streamText[i + 1] === 'T')
    ) {
      chunks.push('\n');
      i += 2;
      continue;
    }
    i++;
  }

  return chunks
    .join(' ')
    .replace(/[^\x20-\x7E\n\t]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/**
 * Extracts readable text page-by-page from a PDF using pdf-lib's built-in
 * stream decoder so both Groq and Gemini receive the full PDF text content.
 */
async function extractTextFromPdfBase64(base64: string): Promise<string> {
  try {
    const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
    const pdfDoc = await PDFDocument.load(bytes, {ignoreEncryption: true});
    const pages = pdfDoc.getPages();
    const pageTexts: string[] = [];

    for (let p = 0; p < pages.length; p++) {
      const page = pages[p];
      const contents = page.node.get(PDFName.of('Contents'));
      if (!contents) {
        continue;
      }

      const streams: PDFRawStream[] = [];
      const resolved = pdfDoc.context.lookup(contents);
      if (resolved instanceof PDFRawStream) {
        streams.push(resolved);
      } else if (resolved instanceof PDFArray) {
        for (let k = 0; k < resolved.size(); k++) {
          const item = pdfDoc.context.lookup(resolved.get(k));
          if (item instanceof PDFRawStream) {
            streams.push(item);
          }
        }
      }

      let combined = '';
      for (const stream of streams) {
        try {
          const decodedBytes = decodePDFRawStream(stream).decode();
          combined += Buffer.from(decodedBytes).toString('latin1') + '\n';
        } catch {
          // Skip undecodable stream
        }
      }

      const extracted = extractTextFromContentStream(combined);
      if (extracted.length > 5) {
        pageTexts.push(`--- Page ${p + 1} ---\n${extracted}`);
      }
    }

    // Cap to ~28,000 chars so LLM context stays fast and reliable
    return pageTexts.join('\n\n').slice(0, 28000);
  } catch {
    return '';
  }
}

interface SummaryBullet {
  term?: string;
  text: string;
  equation?: string;
}

interface SummarySection {
  heading: string;
  bullets: SummaryBullet[];
}

interface StructuredSummary {
  title?: string;
  sections: SummarySection[];
}

export interface DailySummaryPdfResult {
  filePath: string;
  fileSize: number;
  title: string;
}

/**
 * Converts text into WinAnsi-safe characters so pdf-lib's TimesRoman serif font
 * renders cleanly without throwing encoding errors on special Unicode symbols.
 */
function toWinAnsiSafe(input: string): string {
  const replaced = input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, ' -- ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192|\u27F6|\u21D2/g, ' -> ')
    .replace(/\u2190|\u21D0/g, ' <- ')
    .replace(/\u2194|\u21D4/g, ' <-> ')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u2248/g, '~=')
    .replace(/\u221E/g, 'infinity')
    .replace(/\u2211/g, 'Sum')
    .replace(/\u222B/g, 'Integral')
    .replace(/\u221A/g, 'sqrt')
    .replace(/\u2208/g, 'in')
    .replace(/\u2200/g, 'for all')
    .replace(/\u2203/g, 'exists')
    .replace(/\u03B1/g, 'alpha')
    .replace(/\u03B2/g, 'beta')
    .replace(/\u03B3/g, 'gamma')
    .replace(/\u03B4/g, 'delta')
    .replace(/\u0394/g, 'Delta')
    .replace(/\u03B5/g, 'epsilon')
    .replace(/\u03B8/g, 'theta')
    .replace(/\u03BB/g, 'lambda')
    .replace(/\u03BC/g, 'mu')
    .replace(/\u03C0/g, 'pi')
    .replace(/\u03C3/g, 'sigma')
    .replace(/\u03A3/g, 'Sigma')
    .replace(/\u03C9/g, 'omega')
    .replace(/\u03A9/g, 'Omega')
    .replace(/\u2022/g, '-')
    .replace(/\r\n/g, '\n');

  // Keep printable ASCII + standard Latin-1 characters supported by WinAnsi
  let out = '';
  for (let i = 0; i < replaced.length; i++) {
    const code = replaced.charCodeAt(i);
    if (
      code === 10 ||
      (code >= 32 && code <= 126) ||
      (code >= 160 && code <= 255)
    ) {
      out += replaced[i];
    } else {
      out += ' ';
    }
  }
  return out.replace(/[ \t]+/g, ' ').trim();
}

function buildPrompt(
  courseName: string,
  dateLabel: string,
  resources: CourseResource[],
): string {
  const fileList = resources
    .map(
      (r, idx) =>
        `${idx + 1}. [${r.resourceType.toUpperCase()}] ${r.title}${
          r.caption ? ` -- Note: ${r.caption}` : ''
        }`,
    )
    .join('\n');

  return `You are an expert academic note-taker and study assistant. Thoroughly review EVERY attached lecture material (every whiteboard photo, slide photo, and every page of every PDF handout) for the course "${courseName}" on ${dateLabel}.

Files from this day:
${fileList}

Return ONLY valid JSON matching this exact structure (no markdown code fences, no raw LaTeX commands like \\textbf or \\begin{itemize}):
{
  "title": "${courseName} -- Lecture Summary",
  "sections": [
    {
      "heading": "Topic or Section Name",
      "bullets": [
        {
          "term": "Key Concept, Definition, or Step",
          "text": "Thorough, accurate explanation covering all important details, conditions, and examples from the lecture files.",
          "equation": "Optional clean formula, e.g., F = m * a (empty string if none)"
        }
      ]
    }
  ]
}

Critical Rules:
- Summarize the ENTIRE content of EVERY attached file completely from top to bottom. Do NOT filter or restrict the summary to only items matching the folder name "${courseName}" — include ALL content present in the attached photos and PDF pages.
- Be comprehensive: cover EVERY topic, subtopic, definition, theorem, derivation, formula, numerical example, and key takeaway shown across ALL attached photos and ALL PDF pages.
- Do NOT skip later slides/pages or cut the summary short. Create as many sections and bullet points as needed to capture the full document accurately.
- Write formulas in clean readable math notation (e.g., "E = mc^2", "v = u + at", "O(n log n)") without backslashes.
- If a bullet does not have a lead-in term, set "term" to "".
- If a bullet does not have a formula, set "equation" to "".`;
}

function parseStructuredSummary(
  rawText: string,
  courseName: string,
): StructuredSummary {
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
      const sections: SummarySection[] = parsed.sections
        .map((sec: any) => ({
          heading: String(sec?.heading ?? 'Key Points').trim(),
          bullets: Array.isArray(sec?.bullets)
            ? sec.bullets
                .map((b: any) => ({
                  term: b?.term ? String(b.term).trim() : '',
                  text: String(b?.text ?? '').trim(),
                  equation: b?.equation ? String(b.equation).trim() : '',
                }))
                .filter((b: SummaryBullet) => b.text.length > 0)
            : [],
        }))
        .filter((s: SummarySection) => s.bullets.length > 0);
      if (sections.length > 0) {
        return {
          title: parsed.title
            ? String(parsed.title).trim()
            : `${courseName} -- Lecture Summary`,
          sections,
        };
      }
    }
  } catch {
    // Fall back to line-based bullet parsing below
  }

  const lines = cleaned
    .split('\n')
    .map(l => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(l => l.length > 0);

  return {
    title: `${courseName} -- Lecture Summary`,
    sections: [
      {
        heading: 'Key Takeaways',
        bullets: (lines.length > 0
          ? lines
          : ['Summary generated from the files in this folder.']
        ).map(text => ({text})),
      },
    ],
  };
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const safe = toWinAnsiSafe(text);
  if (!safe) {
    return [];
  }
  const words = safe.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

/**
 * Renders the structured summary into an academic LaTeX-styled PDF using
 * Times Roman serif typography, centered title/rule, numbered sections,
 * bulleted items with hanging indents, italic equation callouts, and page numbers.
 */
async function buildLatexStyledPdf(params: {
  summary: StructuredSummary;
  courseName: string;
  dateLabel: string;
  fileCount: number;
  outputPath: string;
}): Promise<number> {
  const {summary, courseName, dateLabel, fileCount, outputPath} = params;

  const pdfDoc = await PDFDocument.create();
  const serifRegular = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const inkBlack = rgb(0.08, 0.08, 0.1);
  const inkMuted = rgb(0.32, 0.34, 0.38);
  const ruleColor = rgb(0.2, 0.2, 0.22);
  const eqBg = rgb(0.96, 0.96, 0.97);
  const eqBorder = rgb(0.84, 0.85, 0.88);

  const pages: PDFPage[] = [];
  let page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
  pages.push(page);
  let y = A4_HEIGHT - MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < MARGIN_BOTTOM) {
      page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
      pages.push(page);
      y = A4_HEIGHT - MARGIN_TOP;
    }
  };

  // --- LaTeX Article Title Block ---
  const docTitle = toWinAnsiSafe(
    summary.title || `${courseName} -- Lecture Summary`,
  );
  const titleLines = wrapTextLines(docTitle, serifBold, 19, CONTENT_WIDTH);
  for (const line of titleLines) {
    const w = serifBold.widthOfTextAtSize(line, 19);
    page.drawText(line, {
      x: (A4_WIDTH - w) / 2,
      y,
      size: 19,
      font: serifBold,
      color: inkBlack,
    });
    y -= 24;
  }

  const subtitle = toWinAnsiSafe(
    `${courseName}   |   ${dateLabel}   |   ${fileCount} ${
      fileCount === 1 ? 'source file' : 'source files'
    }`,
  );
  const subW = serifItalic.widthOfTextAtSize(subtitle, 11);
  page.drawText(subtitle, {
    x: (A4_WIDTH - subW) / 2,
    y: y + 2,
    size: 11,
    font: serifItalic,
    color: inkMuted,
  });
  y -= 14;

  // Classic LaTeX \hrule divider
  page.drawLine({
    start: {x: MARGIN_X, y},
    end: {x: A4_WIDTH - MARGIN_X, y},
    thickness: 0.8,
    color: ruleColor,
  });
  y -= 24;

  // --- Numbered Sections & Bulleted Items ---
  summary.sections.forEach((section, secIdx) => {
    ensureSpace(46);
    const headingText = toWinAnsiSafe(`${secIdx + 1}   ${section.heading}`);
    const headingLines = wrapTextLines(headingText, serifBold, 13.5, CONTENT_WIDTH);
    for (const hLine of headingLines) {
      page.drawText(hLine, {
        x: MARGIN_X,
        y,
        size: 13.5,
        font: serifBold,
        color: inkBlack,
      });
      y -= 18;
    }
    y -= 4;

    const bulletIndent = 18;
    const bulletTextWidth = CONTENT_WIDTH - bulletIndent;
    const bodySize = 11;
    const lineHeight = 16;

    for (const bullet of section.bullets) {
      const termSafe = bullet.term ? toWinAnsiSafe(bullet.term) : '';
      const bodySafe = toWinAnsiSafe(bullet.text);
      const fullLine = termSafe ? `${termSafe}: ${bodySafe}` : bodySafe;
      const wrapped = wrapTextLines(
        fullLine,
        serifRegular,
        bodySize,
        bulletTextWidth,
      );

      ensureSpace(wrapped.length * lineHeight + (bullet.equation ? 32 : 10));

      // Draw crisp bullet dot on the first line
      page.drawCircle({
        x: MARGIN_X + 6,
        y: y + 3.5,
        size: 2.1,
        color: inkBlack,
      });

      wrapped.forEach((line, lineIdx) => {
        // Bold the lead-in "Term:" on the first line when it fits cleanly
        if (lineIdx === 0 && termSafe && line.startsWith(`${termSafe}:`)) {
          const prefix = `${termSafe}:`;
          const rest = line.slice(prefix.length);
          page.drawText(prefix, {
            x: MARGIN_X + bulletIndent,
            y,
            size: bodySize,
            font: serifBold,
            color: inkBlack,
          });
          const prefixW = serifBold.widthOfTextAtSize(prefix, bodySize);
          if (rest) {
            page.drawText(rest, {
              x: MARGIN_X + bulletIndent + prefixW,
              y,
              size: bodySize,
              font: serifRegular,
              color: inkBlack,
            });
          }
        } else {
          page.drawText(line, {
            x: MARGIN_X + bulletIndent,
            y,
            size: bodySize,
            font: serifRegular,
            color: inkBlack,
          });
        }
        y -= lineHeight;
      });

      if (bullet.equation) {
        const eqSafe = toWinAnsiSafe(bullet.equation);
        if (eqSafe) {
          const eqLines = wrapTextLines(
            eqSafe,
            serifItalic,
            11.5,
            bulletTextWidth - 24,
          );
          const boxHeight = eqLines.length * 16 + 12;
          ensureSpace(boxHeight + 8);
          page.drawRectangle({
            x: MARGIN_X + bulletIndent,
            y: y - boxHeight + 12,
            width: bulletTextWidth,
            height: boxHeight,
            color: eqBg,
            borderColor: eqBorder,
            borderWidth: 0.6,
          });
          let eqY = y - 3;
          for (const eLine of eqLines) {
            const ew = serifItalic.widthOfTextAtSize(eLine, 11.5);
            page.drawText(eLine, {
              x: MARGIN_X + bulletIndent + (bulletTextWidth - ew) / 2,
              y: eqY,
              size: 11.5,
              font: serifItalic,
              color: inkBlack,
            });
            eqY -= 16;
          }
          y -= boxHeight + 4;
        }
      }

      y -= 5;
    }

    y -= 10;
  });

  // --- Centered Serif Page Numbers (classic LaTeX article footer) ---
  pages.forEach((p, idx) => {
    const pageNum = String(idx + 1);
    const numW = serifRegular.widthOfTextAtSize(pageNum, 10);
    p.drawText(pageNum, {
      x: (A4_WIDTH - numW) / 2,
      y: 30,
      size: 10,
      font: serifRegular,
      color: inkMuted,
    });
  });

  const outBytes = await pdfDoc.save();
  const outBase64 = Buffer.from(outBytes).toString('base64');
  await RNFS.writeFile(outputPath, outBase64, 'base64');
  return outBytes.length;
}

async function loadAttachments(
  resources: CourseResource[],
): Promise<LoadedAttachment[]> {
  const loaded: LoadedAttachment[] = [];
  for (const res of resources) {
    try {
      const normalized = res.filePath.startsWith('file://')
        ? res.filePath.replace('file://', '')
        : res.filePath;
      const exists = await RNFS.exists(normalized);
      if (!exists) {
        continue;
      }
      const stat = await RNFS.stat(normalized);
      if (Number(stat.size) > MAX_FILE_BYTES) {
        continue;
      }
      const base64 = await RNFS.readFile(normalized, 'base64');
      const mimeType =
        res.resourceType === 'pdf'
          ? 'application/pdf'
          : normalized.toLowerCase().endsWith('.png')
          ? 'image/png'
          : 'image/jpeg';
      const extractedText =
        res.resourceType === 'pdf'
          ? await extractTextFromPdfBase64(base64)
          : undefined;
      loaded.push({resource: res, mimeType, base64, extractedText});
    } catch {
      // Skip unreadable file
    }
  }
  return loaded;
}

async function callGeminiSummary(
  prompt: string,
  attachments: LoadedAttachment[],
  apiKey: string,
): Promise<string> {
  const parts: Array<Record<string, any>> = [{text: prompt}];
  for (const att of attachments) {
    parts.push({
      inline_data: {
        mime_type: att.mimeType,
        data: att.base64,
      },
    });
  }

  const requestBody = JSON.stringify({
    contents: [{parts}],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2,
      maxOutputTokens: 8192,
    },
  });

  const RETRYABLE = [404, 429, 500, 503];
  const REQUEST_TIMEOUT_MS = 45000;
  const TOTAL_LIMIT_MS = 60000;
  const startedAt = Date.now();
  let response: Response | undefined;
  let timedOut = false;

  for (const model of GEMINI_MODELS) {
    if (Date.now() - startedAt > TOTAL_LIMIT_MS) {
      break;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      response = await fetch(
        `${geminiEndpoint(model)}?key=${encodeURIComponent(apiKey.trim())}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: requestBody,
          signal: controller.signal,
        },
      );
      timedOut = false;
    } catch {
      if (controller.signal.aborted) {
        timedOut = true;
        continue;
      }
      throw new Error('Could not reach Gemini. Check your internet connection.');
    } finally {
      clearTimeout(timer);
    }

    if (!RETRYABLE.includes(response.status)) {
      break;
    }
  }

  if (timedOut || (response && [429, 500, 503].includes(response.status))) {
    throw new Error(
      'API traffic is high right now or limits were reached. Please wait a moment and try again.',
    );
  }
  if (!response || !response.ok) {
    if (response && (response.status === 401 || response.status === 403)) {
      throw new Error(
        'Your Gemini API key appears to be invalid. Please check it in Settings.',
      );
    }
    throw new Error(
      'API traffic is high right now or limits were reached. Please wait a moment and try again.',
    );
  }

  const payload = await response.json();
  const text: string | undefined =
    payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned an empty summary.');
  }
  return text;
}

async function getGroqVisionModels(apiKey: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: {Authorization: `Bearer ${apiKey}`},
      signal: controller.signal,
    });
    if (!res.ok) {
      return GROQ_PREFERRED;
    }
    const data = await res.json();
    const ids: string[] = (data?.data ?? []).map((m: any) => String(m.id));
    const preferred = GROQ_PREFERRED.filter(id => ids.includes(id));
    const others = ids.filter(
      id => !preferred.includes(id) && GROQ_VISION_PATTERN.test(id),
    );
    const list = [...preferred, ...others].slice(0, 3);
    return list.length > 0 ? list : GROQ_PREFERRED;
  } catch {
    return GROQ_PREFERRED;
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqSummary(
  prompt: string,
  attachments: LoadedAttachment[],
  apiKey: string,
): Promise<string> {
  const imageAttachments = attachments
    .filter(a => a.resource.resourceType === 'image')
    .slice(0, 5);
  const pdfTexts = attachments
    .filter(a => a.resource.resourceType === 'pdf' && a.extractedText)
    .map(
      a =>
        `=== PDF FILE: ${a.resource.title} ===\n${a.extractedText}`,
    );

  // Never hallucinate from just the course code if no actual content is readable
  if (imageAttachments.length === 0 && pdfTexts.length === 0) {
    throw new Error(
      'Could not read scanned PDF content with Groq right now. Please check your Gemini API key in Settings or try again in a moment.',
    );
  }

  const groqPrompt =
    pdfTexts.length > 0
      ? `${prompt}\n\nEXTRACTED FULL TEXT FROM ATTACHED PDF(S):\n${pdfTexts.join(
          '\n\n',
        )}`
      : prompt;

  const contentParts: Array<Record<string, any>> = [
    {type: 'text', text: groqPrompt},
  ];
  for (const img of imageAttachments) {
    contentParts.push({
      type: 'image_url',
      image_url: {
        url: `data:${img.mimeType};base64,${img.base64}`,
      },
    });
  }

  // If we only have extracted PDF text (no images), we can also use Groq's fast text models
  const models =
    imageAttachments.length > 0
      ? await getGroqVisionModels(apiKey.trim())
      : [
          'llama-3.3-70b-versatile',
          ...(await getGroqVisionModels(apiKey.trim())),
        ];
  const startedAt = Date.now();
  let lastError =
    'API traffic is high right now or limits were reached. Please wait a moment and try again.';

  for (const model of models) {
    if (Date.now() - startedAt > 30000) {
      break;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    let response: Response;
    try {
      response = await fetch(GROQ_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: 4096,
          response_format: {type: 'json_object'},
          messages: [{role: 'user', content: contentParts}],
        }),
        signal: controller.signal,
      });
    } catch {
      lastError =
        'API traffic is high right now or limits were reached. Please wait a moment and try again.';
      continue;
    } finally {
      clearTimeout(timer);
    }

    if (response.ok) {
      const payload = await response.json();
      const text: string | undefined = payload?.choices?.[0]?.message?.content;
      if (text) {
        return text;
      }
      lastError = 'Groq returned an empty summary.';
      continue;
    }
    if (response.status === 401 || response.status === 403) {
      lastError =
        'Your Groq API key appears to be invalid. Please check it in Settings.';
      break;
    }
    if (response.status === 429) {
      lastError =
        'Groq usage limit reached right now. Please wait a minute and try again.';
    } else {
      lastError =
        'API traffic is high right now or limits were reached. Please wait a moment and try again.';
    }
  }

  throw new Error(lastError);
}

/**
 * Summarizes all files of a course on a given date and writes a clean,
 * LaTeX-styled academic PDF directly into that date's folder on disk.
 */
export async function generateDailySummaryPdf(params: {
  courseId: number;
  courseName: string;
  weekNumber: number;
  dateKey: string;
  dateLabel: string;
  resources: CourseResource[];
  keys: AiKeys;
}): Promise<DailySummaryPdfResult> {
  const {
    courseId,
    courseName,
    weekNumber,
    dateKey,
    dateLabel,
    resources,
    keys,
  } = params;

  const geminiKey = keys.geminiKey.trim();
  const groqKey = keys.groqKey.trim();

  if (!geminiKey && !groqKey) {
    throw new Error(
      'Please add a Gemini or Groq API key in Settings before generating a daily summary.',
    );
  }

  // Skip previously generated daily summary PDFs so regenerating doesn't loop on itself
  const sourceResources = resources.filter(
    r => !r.title.startsWith('Daily Summary'),
  );
  if (sourceResources.length === 0) {
    throw new Error('There are no lecture files in this date folder to summarize.');
  }

  const attachments = await loadAttachments(sourceResources);
  const prompt = buildPrompt(courseName, dateLabel, sourceResources);

  const errors: string[] = [];
  let rawText: string | undefined;

  if (geminiKey) {
    try {
      rawText = await callGeminiSummary(prompt, attachments, geminiKey);
    } catch (err: any) {
      errors.push(`Gemini: ${err?.message ?? 'failed'}`);
    }
  }
  if (!rawText && groqKey) {
    try {
      rawText = await callGroqSummary(prompt, attachments, groqKey);
    } catch (err: any) {
      errors.push(`Groq: ${err?.message ?? 'failed'}`);
    }
  }
  if (!rawText) {
    throw new Error(errors.join('\n\n'));
  }

  const structured = parseStructuredSummary(rawText, courseName);
  const targetDir = getDateFolderPath(courseId, weekNumber, dateKey);
  await RNFS.mkdir(targetDir);

  const safeCourse = courseName
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const outputPath = `${targetDir}/Daily_Summary_${safeCourse}_${Date.now()}.pdf`;

  const fileSize = await buildLatexStyledPdf({
    summary: structured,
    courseName,
    dateLabel,
    fileCount: sourceResources.length,
    outputPath,
  });

  return {
    filePath: outputPath,
    fileSize,
    title: `Daily Summary — ${dateLabel}`,
  };
}
