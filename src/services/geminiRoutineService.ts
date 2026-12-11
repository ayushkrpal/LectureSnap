import {ExtractedSlot} from '../types/models';
import {minutesTo24Hour, parseTimeToMinutes} from '../utils/dateWeekUtils';

// Tried in order. If Google retires a model (404), the next one is used.
// 'gemini-flash-latest' is Google's alias that always points to the newest Flash model.
const GEMINI_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
];
const geminiEndpoint = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const EXTRACTION_PROMPT = `You are a timetable extraction assistant for a student mobile app.
Inspect this class routine / weekly timetable image carefully and extract EVERY scheduled class slot across ALL days shown in the table.

Return ONLY valid JSON matching this exact shape:
{
  "slots": [
    {
      "courseName": "Data Structures",
      "dayOfWeek": 1,
      "startTime": "09:00",
      "endTime": "10:00",
      "room": "Room 304"
    }
  ]
}

Critical Rules:
- Read EVERY row of the timetable from top to bottom. Check each day one by one: Monday (1), Tuesday (2), Wednesday (3), Thursday (4), Friday (5), and Saturday (6) if present.
- NEVER stop early or skip the bottom row (especially Friday). Double-check the Friday row before finishing.
- dayOfWeek must be an integer: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, 7=Sunday.
- startTime and endTime must be 24-hour "HH:MM" strings (e.g., "14:00", "16:55").
- Skip lunch breaks, recess, free periods, and empty cells.
- Use consistent, clean course names/codes across slots for the same course.
- If a room or location is not visible, set "room" to "".
- If the same course occupies consecutive adjacent columns/hours on the same day, merge them into ONE single slot with the combined startTime and endTime (for example, 08:00 to 09:55).`;

interface RawGeminiSlot {
  courseName?: string;
  dayOfWeek?: number | string;
  startTime?: string;
  endTime?: string;
  room?: string;
}

function normalizeDayOfWeek(raw: number | string | undefined): number {
  if (typeof raw === 'number' && raw >= 1 && raw <= 7) {
    return Math.round(raw);
  }
  const str = String(raw ?? '')
    .trim()
    .toLowerCase();
  if (str.startsWith('mon') || str === '1') {
    return 1;
  }
  if (str.startsWith('tue') || str === '2') {
    return 2;
  }
  if (str.startsWith('wed') || str === '3') {
    return 3;
  }
  if (str.startsWith('thu') || str === '4') {
    return 4;
  }
  if (str.startsWith('fri') || str === '5') {
    return 5;
  }
  if (str.startsWith('sat') || str === '6') {
    return 6;
  }
  if (str.startsWith('sun') || str === '7') {
    return 7;
  }
  return 1;
}

async function callGemini(
  base64Image: string,
  mimeType: string,
  apiKey: string,
): Promise<string> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(
      'Please add your Gemini API key in Settings before extracting a routine.',
    );
  }

  const requestBody = JSON.stringify({
        contents: [
          {
            parts: [
              {text: EXTRACTION_PROMPT},
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Image,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
          maxOutputTokens: 8192,
        },
      });

  // 404 = model retired, 429 = rate limit, 500/503 = Google overloaded.
  // Each request is limited to 30 seconds, and the whole extraction to about 60 seconds.
  const RETRYABLE = [404, 429, 500, 503];
  const REQUEST_TIMEOUT_MS = 20000;
  const TOTAL_LIMIT_MS = 20000;
  const startedAt = Date.now();
  const wait = (ms: number) => new Promise<void>(resolve => setTimeout(() => resolve(), ms));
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
        `${geminiEndpoint(model)}?key=${encodeURIComponent(trimmedKey)}`,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: requestBody,
          signal: controller.signal,
        },
      );
      timedOut = false;
    } catch (error) {
      if (controller.signal.aborted) {
        timedOut = true;
        continue; // too slow, try the next model
      }
      throw new Error('Gemini request failed. Check your internet connection.');
    } finally {
      clearTimeout(timer);
    }
    if (!RETRYABLE.includes(response.status)) {
      break;
    }
    if (response.status !== 404) {
      await wait(1000);
    }
  }

  if (
    timedOut ||
    (response && [429, 500, 503].includes(response.status))
  ) {
    throw new Error(
      'Gemini is busy or slow right now. Please wait a minute and tap Extract again, or enter the timetable manually.',
    );
  }

  if (!response || !response.ok) {
    if (!response) {
      throw new Error('Could not reach Gemini. Check your internet connection.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'Your Gemini API key appears to be invalid. Please check it in Settings.',
      );
    }
    throw new Error(
      'API traffic is high right now or limits were reached. Please wait a moment and try again.',
    );
  }

  const payload = await response.json();
  const rawText: string | undefined =
    payload?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error(
      'Gemini returned an empty response. Try uploading a clearer image of your timetable.',
    );
  }
  return rawText;
}

// Groq vision models (OpenAI-compatible API). Groq retires models often, so the app
// asks Groq which models this key can use and picks image-capable ones.
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_PREFERRED = [
  'qwen/qwen3.8-27b',
  'meta-models/muse-spark-open',
  'meta-llama/llama-4-scout-17b-16e-instruct',
];
const GROQ_VISION_PATTERN = /vision|-vl|scout|maverick|qwen3\.|muse|gemma-3|llama-4/i;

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

async function callGroq(
  base64Image: string,
  mimeType: string,
  apiKey: string,
): Promise<string> {
  let lastError = 'Groq request failed. Check your internet connection.';
  const models = await getGroqVisionModels(apiKey.trim());
  const startedAt = Date.now();
  for (const model of models) {
    if (Date.now() - startedAt > 20000) {
      break;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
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
          temperature: 0.1,
          max_tokens: 4096,
          response_format: {type: 'json_object'},
          messages: [
            {
              role: 'user',
              content: [
                {type: 'text', text: EXTRACTION_PROMPT},
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:${mimeType || 'image/jpeg'};base64,${base64Image}`,
                  },
                },
              ],
            },
          ],
        }),
        signal: controller.signal,
      });
    } catch {
      lastError = controller.signal.aborted
        ? 'Groq is slow right now. Please try again in a minute.'
        : 'Groq request failed. Check your internet connection.';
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
      lastError = 'Groq returned an empty response. Try a clearer image.';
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

export interface AiKeys {
  geminiKey: string;
  groqKey: string;
}

// Tries Gemini first (if a key is saved), then Groq (if a key is saved).
export async function extractTimetableFromImage(
  base64Image: string,
  mimeType: string,
  keys: AiKeys,
): Promise<ExtractedSlot[]> {
  const geminiKey = keys.geminiKey.trim();
  const groqKey = keys.groqKey.trim();
  if (!geminiKey && !groqKey) {
    throw new Error(
      'Please add a Gemini or Groq API key in Settings before extracting a routine.',
    );
  }

  const errors: string[] = [];
  let rawText: string | undefined;
  if (geminiKey) {
    try {
      rawText = await callGemini(base64Image, mimeType, geminiKey);
    } catch (err: any) {
      errors.push(`Gemini: ${err?.message ?? 'failed'}`);
    }
  }
  if (!rawText && groqKey) {
    try {
      rawText = await callGroq(base64Image, mimeType, groqKey);
    } catch (err: any) {
      errors.push(`Groq: ${err?.message ?? 'failed'}`);
    }
  }
  if (!rawText) {
    throw new Error(errors.join('\n\n'));
  }
  return parseSlots(rawText);
}

function parseSlots(rawText: string): ExtractedSlot[] {
  let parsed: {slots?: RawGeminiSlot[]};
  try {
    const cleaned = rawText
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(
      'Could not read the extracted timetable format. Please try again with a clearer routine image.',
    );
  }

  const rawSlots = Array.isArray(parsed.slots) ? parsed.slots : [];
  if (rawSlots.length === 0) {
    throw new Error(
      'No classes were detected in this image. Make sure the timetable text is readable and try again.',
    );
  }

  // Normalize case-variant course names so "dsa" and "DSA" become one course
  const canonicalCourseNames = new Map<string, string>();

  const normalized: ExtractedSlot[] = [];
  rawSlots.forEach((item, index) => {
    const nameRaw = (item.courseName ?? '').trim();
    if (!nameRaw) {
      return;
    }
    const lowerKey = nameRaw.toLowerCase();
    if (!canonicalCourseNames.has(lowerKey)) {
      canonicalCourseNames.set(lowerKey, nameRaw);
    }
    const canonicalName = canonicalCourseNames.get(lowerKey)!;

    const startMin = parseTimeToMinutes(item.startTime ?? '09:00');
    let endMin = parseTimeToMinutes(item.endTime ?? '10:00');
    if (endMin <= startMin) {
      endMin = Math.min(23 * 60 + 59, startMin + 60);
    }

    normalized.push({
      id: `slot_${Date.now()}_${index}`,
      courseName: canonicalName,
      dayOfWeek: normalizeDayOfWeek(item.dayOfWeek),
      startTime: minutesTo24Hour(startMin),
      endTime: minutesTo24Hour(endMin),
      room: (item.room ?? '').trim(),
    });
  });

  normalized.sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) {
      return a.dayOfWeek - b.dayOfWeek;
    }
    return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
  });

  return normalized;
}
