# Agent Guide — LectureSnap

This file gives AI coding agents everything needed to understand, navigate, and safely modify the **LectureSnap** codebase.

---

## 1. Project Overview

**LectureSnap** is an offline-first **Android** academic productivity application built with **React Native CLI + TypeScript** (no Expo). Students use it to:
- Parse weekly college timetables from a photo using **Gemini** (primary) with automatic **Groq** fallback.
- Organize lecture photos and PDFs into **Course Folders** (`Course → Week N → YYYY-MM-DD`) in either **Auto** (schedule-sorted) or **Manual** (Android file-manager) mode.
- Maintain custom folders under **Others** (`Normal` flat file list or `Course` week/date hierarchy).
- Track per-course **Attendance** directly from the Timetable tab (merging consecutive back-to-back slots as one class).
- Generate **AI Daily Summary PDFs** (LaTeX-styled academic notes saved permanently in the date folder) and **Master PDFs** (combined week/course PDFs).
- Use built-in student **Tools**: **Scan** (multi-page document scanner with cropping & A4 PDF export) and **Unit Converter**.

---

## 2. Tech Stack & Key Dependencies

- **Framework:** React Native `0.88.2` (Bare CLI, React `19.3.0`, TypeScript `6.x`)
- **Navigation:** `@react-navigation/native`, `@react-navigation/native-stack`, `@react-navigation/bottom-tabs`
- **Database:** `react-native-sqlite-storage` (`lecturesnap.db`, local SQLite with foreign keys enabled)
- **Filesystem & Sharing:** `react-native-fs`, `react-native-share`, `react-native-blob-util`
- **Camera & Media:** `react-native-vision-camera` v5, `react-native-image-picker`, `@react-native-documents/picker`
- **PDF Engine:** `pdf-lib` (PDF creation, image embedding, clipping/cropping, on-device stream text extraction), `react-native-pdf` (native viewer)
- **Icons:** `react-native-vector-icons/MaterialCommunityIcons`
- **AI Providers (direct REST `fetch`, no SDK):** Google Gemini API (primary) + Groq OpenAI-compatible API (automatic fallback)
- **Android Build Patch:** `scripts/patch-android-libs.js` runs on `npm postinstall` to patch third-party Android library build compatibility.

---

## 3. Repository Structure

```text
├── App.tsx                           # Root entry: ThemeProvider, SafeAreaProvider, DB init, AppNavigator
├── android/                          # Native Android project (Gradle, MainActivity.kt, AndroidManifest.xml)
├── scripts/
│   └── patch-android-libs.js         # Postinstall Android library compatibility patcher
├── __tests__/
│   ├── App.test.tsx
│   └── courseRecommender.test.ts     # Schedule-ranking unit tests
└── src/
    ├── constants/
    │   └── colors.ts                 # Light/dark monochrome palettes, accents, SPACING, RADIUS, COURSE_PALETTE
    ├── context/
    │   └── ThemeContext.tsx          # Persistent light/dark theme provider (useAppTheme, useThemeMode)
    ├── types/
    │   ├── models.ts                 # Core domain types (Course, TimetableSlot, CourseResource, etc.)
    │   ├── navigation.ts             # TabParamList & RootStackParamList
    │   └── declarations.d.ts         # Ambient module declarations
    ├── db/
    │   └── database.ts               # All SQLite schema, auto-migrations, and CRUD queries
    ├── utils/
    │   └── dateWeekUtils.ts          # Date keys (YYYY-MM-DD), week calculations, consecutive-slot grouping
    ├── navigation/
    │   └── AppNavigator.tsx          # Bottom tabs (Home, Timetable, Settings) + Native Stack screens
    ├── components/
    │   ├── ui.tsx                    # Shared primitives (SegmentedControl, SectionHeader, CaptureActionBar, EmptyState, SavedPdfCard, etc.)
    │   ├── CourseFolderCard.tsx      # 2-column grid folder card (supports optional one-tap delete)
    │   ├── ResourceCard.tsx          # Photo/PDF list item card
    │   ├── RecommendedFoldersSheet.tsx # Bottom sheet for Auto schedule-ranked or Manual destination selection
    │   └── ImageZoomModal.tsx        # Full-screen image viewer with title/notes editing & share
    ├── screens/
    │   ├── HomeScreen.tsx            # Folders hub (Course Folders, Others, Tools) | Attendance tab + Roll Number pill
    │   ├── FolderHubScreen.tsx       # Grid view for 'course' (Auto/Manual toggle) or 'other' (Add Folder)
    │   ├── CourseDetailScreen.tsx    # Week folders list (or flat file list for folderLayout='normal') + Course Master PDF
    │   ├── WeekDetailScreen.tsx      # Day folders list inside a week + Weekly Master PDF + Manual Add Day
    │   ├── DateDetailScreen.tsx      # Files inside a date folder + Capture bar + AI Daily Summary PDF
    │   ├── TimetableScreen.tsx       # 7-day strip, vertical class timeline, attendance tick buttons
    │   ├── UploadRoutineScreen.tsx   # Pick/capture timetable image & run AI extraction
    │   ├── ReviewTimetableScreen.tsx # Edit/confirm extracted slots before saving to SQLite
    │   ├── SettingsScreen.tsx        # Dark Mode, Gemini/Groq accordion cards, Roll Number, Semester Start Date
    │   ├── CameraScreen.tsx          # VisionCamera v5 capture flow
    │   ├── PdfViewerScreen.tsx       # Full-screen react-native-pdf reader with share action
    │   ├── ToolsScreen.tsx           # Student toolbox (Scan, Unit Converter)
    │   ├── DocumentScannerScreen.tsx # Multi-page document capture, edge cropping, rotation, A4 PDF export
    │   └── UnitConverterScreen.tsx   # Engineering unit converter (Length, Mass, Pressure, Energy, Temp, Angle, Data)
    └── services/
        ├── folderStorage.ts          # On-disk directory paths & file copy/delete helpers (DocumentDirectoryPath)
        ├── resourceImportService.ts  # Gallery & PDF pickers + saving imported files to disk + SQLite
        ├── courseRecommender.ts      # Ranks courses by live schedule (in-session > starting soon > today > tomorrow)
        ├── geminiRoutineService.ts   # Timetable image → structured slots via Gemini + Groq fallback
        ├── dailySummaryService.ts    # Reads photos/PDFs (with on-device pdf-lib text extraction) → LaTeX-styled PDF
        ├── masterPdfGenerator.ts     # Merges images + PDFs into a single Master PDF + native share
        └── documentScannerService.ts # Builds cropped/rotated A4 PDFs via pdf-lib and saves to Others → CamScanner
```

---

## 4. Navigation Architecture

Defined in [src/types/navigation.ts](src/types/navigation.ts) and [src/navigation/AppNavigator.tsx](src/navigation/AppNavigator.tsx):

- **Bottom Tabs (`TabParamList`):**
  - `Home` (`HomeScreen`)
  - `Timetable` (`TimetableScreen`)
  - `Settings` (`SettingsScreen`)
- **Native Stack (`RootStackParamList`):**
  - `MainTabs`
  - `FolderHub` (`{ category: 'course' | 'other', title: string }`)
  - `CourseDetail` (`{ courseId, courseName, courseColor, folderLayout? }`)
  - `WeekDetail` (`{ courseId, courseName, courseColor, weekNumber, weekLabel }`)
  - `DateDetail` (`{ courseId, courseName, courseColor, weekNumber, weekLabel, dateKey }`)
  - `Camera` (`{ preselectedCourseId?, targetDateKey?, targetWeekNumber?, targetWeekLabel?, manualMode? }`)
  - `PdfViewer` (`{ filePath, title }`)
  - `UploadRoutine`, `ReviewTimetable`
  - `Tools`, `DocumentScanner`, `UnitConverter`

---

## 5. Data Layer (SQLite + Filesystem)

### SQLite Database (`lecturesnap.db` in [src/db/database.ts](src/db/database.ts))
All schema upgrades use idempotent `ensure*` helpers (`CREATE TABLE IF NOT EXISTS` / `PRAGMA table_info` checks) so existing user databases migrate safely without data loss.

| Table | Purpose |
| --- | --- |
| `courses` | All folders. `category`: `'course' \| 'other'`. `folder_layout`: `'course'` (Week → Date) or `'normal'` (flat ordered file list). |
| `timetable_slots` | Weekly class slots (`course_id`, `day_of_week` 0–6 Mon–Sun, `start_minutes`, `end_minutes`, `room`). |
| `course_resources` | Saved photos & PDFs (`course_id`, `resource_type` `'image' \| 'pdf'`, `week_number`, `week_label`, `date_key`, `file_path`, `caption`). |
| `manual_weeks` | Manually created (possibly empty) week folders (`course_id`, `week_number`, `week_label`). |
| `manual_dates` | Manually created (possibly empty) day folders (`course_id`, `week_number`, `date_key`). |
| `attendance_logs` | Marked attendance (`slot_id`, `course_id`, `date_key`), unique per `(slot_id, date_key)`. |
| `generated_pdfs` | Persisted Master PDFs (`scope`: `'course' \| 'week'`, `course_id`, `week_number`, `file_path`). |
| `daily_summaries` | Cached daily summary metadata per `(course_id, date_key)`. |
| `app_settings` | Key-value store for user preferences & API keys. |

### `app_settings` Keys
- `gemini_api_key`, `groq_api_key` — AI credentials (stored locally on device only; **never** hardcode or commit keys).
- `roll_number` — Student roll number shown in header badge (editable from Home or Settings).
- `semester_start_date` — `YYYY-MM-DD`, defaults to `YYYY-01-01` of the current year via `getOrInitSemesterStartDate()`.
- `dark_mode` — `'1'` or `'0'`.
- `auto_sort_enabled` — `'1'` (Auto schedule-sorting) or `'0'` (Manual file-manager mode inside Course Folders).

### On-Disk Storage ([src/services/folderStorage.ts](src/services/folderStorage.ts))
Files live under `RNFS.DocumentDirectoryPath/LectureSnap/course_<id>/week_<n>/<YYYY-MM-DD>/`. Deleting a course, week, date, or resource cleans up both SQLite rows and on-disk files.

---

## 6. Core Workflows & Business Logic

1. **Course Folders — Auto vs. Manual Mode**
   - Controlled by the **Auto** switch in `FolderHubScreen` (`auto_sort_enabled`).
   - **Auto ON:** Top `CaptureActionBar` (`Take Photo`, `Gallery`, `Import PDF`) opens `RecommendedFoldersSheet` ranked by live schedule (`courseRecommender.ts`: in-session → starting soon → today's finished classes → tomorrow's classes).
   - **Auto OFF (Manual):** Works like an Android phone file manager:
     - `FolderHubScreen`: Add/delete Course folders directly.
     - `CourseDetailScreen`: Add/delete Week folders (`manual_weeks`).
     - `WeekDetailScreen`: Add/delete Day folders (`manual_dates`) with Today/Yesterday/Tomorrow presets.
     - `DateDetailScreen`: Add/delete photos and PDFs directly inside that day.
2. **Others & Folder Layouts**
   - Users can create custom folders as either **Normal** (flat ordered file list, e.g., `CamScanner` created by **Scan**) or **Course** (full Week → Date hierarchy + Master PDF & Daily Summary).
3. **Attendance Calculation**
   - Computed strictly over classes held between `semester_start_date` and now (`dateWeekUtils.ts`).
   - Consecutive same-course slots with `<= 15`-minute gap are grouped as **1 class** both in percentage calculation and when toggling ticks in `TimetableScreen`.
   - If `today < semester_start_date` or 0 classes have been held yet, shows a neutral/amber `Not started` state instead of `100%`.
4. **AI Extraction & Daily Summary Fallback**
   - **Gemini** is always tried first across a prioritized Flash model list (`gemini-flash-latest`, `gemini-3.5-flash`, etc.) with timeouts.
   - On quota/overload/network failure, automatically falls back to **Groq** (dynamically querying `/v1/models` for available vision/text models and stripping `<think>` tags).
   - For PDF summarization under Groq fallback, `dailySummaryService.ts` extracts text on-device using `pdf-lib`'s `decodePDFRawStream` so Groq summarizes the actual document content rather than just the folder name.
   - Generated Daily Summary PDFs are rendered with `pdf-lib` in a LaTeX-inspired academic layout (Times Roman, numbered sections, bullets, equation callouts) and saved permanently as a resource inside that date folder.
5. **Tools**
   - **Scan (`DocumentScannerScreen` + `documentScannerService.ts`):** Captures/picks pages, supports interactive edge cropping (`pdf-lib` clipping path), rotation, reordering, and saves an A4 PDF permanently inside **Others → CamScanner** (`folderLayout: 'normal'`).
   - **Unit Converter (`UnitConverterScreen`):** From → To converter with Swap across Length, Mass, Pressure, Energy, Temperature, Angle, and Data.

---

## 7. Design System & UI Guidelines

- **Palette & Theme:** Always read colours from `useAppTheme()` ([src/context/ThemeContext.tsx](src/context/ThemeContext.tsx)) backed by [src/constants/colors.ts](src/constants/colors.ts). Never hardcode light-only colours (`#FFFFFF`, `#111111`) directly in screens — every screen must support both Light and Dark modes cleanly.
- **Visual Style:** Minimalist monochrome aesthetic (Apple Notes / Linear / Notion). Thin `1px` borders instead of heavy shadows, generous spacing (`SPACING.screen = 20`, `RADIUS.card = 16`, `RADIUS.button = 12`, `RADIUS.sm = 8`), and restrained accent usage (`primary` blue, `purple` for AI, `success` green, `warning` amber, `danger` red).
- **Grid Alignment:** In 2-column `FlatList` grids (`FolderHubScreen`), wrap both real cards and odd-row spacers in identical `<View style={{flex: 1}}>` cells so column widths stay pixel-equal in Yoga.
- **Copy:** Keep UI labels plain-English, concise, and minimal — avoid verbose explanations, abbreviations, or raw HTTP error codes in user-facing text.

---

## 8. Development & Verification Commands

Run these from the project root (`CSX_TASX_2`):

```powershell
# Type-check entire TypeScript codebase (run after every edit)
npx tsc --noEmit

# Run unit tests
npx jest

# Start Metro bundler (press 'r' to reload JS changes on emulator/device)
npm start

# Build & install debug APK on connected Android emulator/device
npm run android

# Lint
npm run lint
```

> **Windows PowerShell Note:** Use `;` instead of `&&` when chaining commands in PowerShell 5.1.

---

## 9. Important Rules & Constraints for Agents

1. **Preserve existing architecture & data:** Do not drop or rename existing SQLite tables/columns or change `folderStorage.ts` directory paths. Always add new columns/tables via idempotent `ensure*` migrations.
2. **Avoid unnecessary native dependencies:** Pure JS/TS changes reload instantly via Metro (`r`). Adding a native library requires a full Gradle rebuild (`npm run android`) and may interact with `scripts/patch-android-libs.js`.
3. **Never commit secrets:** API keys live strictly in SQLite `app_settings` on the user's device. Never hardcode Gemini/Groq keys or commit `.env` files.
4. **Always verify before finishing:** Run `npx tsc --noEmit` (and relevant Jest tests when touching `src/services/` or `src/utils/`) after edits.
5. **Keep changes scoped:** Do not remove existing features (e.g., Auto/Manual toggle, AI fallback, Master PDF, Daily Summary, Scan, Unit Converter) when refactoring or adding new ones.
