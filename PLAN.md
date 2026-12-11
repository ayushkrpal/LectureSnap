# LectureSnap — Project Plan (React Native + Gemini)

**App Name:** LectureSnap  
**Platform:** Android (React Native, TypeScript)  
**Core Concept:** Upload your class routine once -> **Gemini** extracts your weekly timetable and auto-creates course folders -> **Take a Photo**, **Import from Gallery**, or **Import a PDF** (e.g., notes shared on WhatsApp) -> The app recommends the **top 5–6 nearest-time course folders** from your weekday schedule at the top -> One tap saves into **Course -> Week -> Date** folders -> Read both images and PDFs inside the app, and generate a **Master PDF** combining all photos and documents for any Day, Week, or entire Course.

---

## 1. Overview & Problem Statement

Students receive and create study material from multiple places every single day: whiteboard photos, gallery screenshots, and PDF handouts or slides forwarded on WhatsApp. Without a structured system, photos get buried in the camera roll and PDFs get lost in the Downloads folder.

**LectureSnap** turns your weekly routine into an organized **Semester Resource Vault**:
1. **One-time routine upload:** Upload a photo or screenshot of your timetable. **Gemini** parses the schedule into structured weekly slots and creates all your course folders automatically.
2. **Time-ranked folder recommendations:** Whenever you take a photo or import a photo/PDF, the app checks the current day and time against your weekly schedule and recommends the **top 5–6 nearest-time course folders** at the top (with the currently running or closest class ranked #1) for one-tap filing.
3. **Three ways to add resources:**
   - **Take Photo** (in-app camera)
   - **Import from Gallery** (single or multi-select photos)
   - **Import PDF Document** (pick PDFs from WhatsApp Documents, Downloads, or Drive into any Date/Week/Course folder)
4. **Automatic folder hierarchy:** All photos and PDFs are stored cleanly under **Course -> Week Folder -> Date Folder**.
5. **Read everything in one place:** View photos with full-screen zoom AND read imported PDFs directly inside the app.
6. **Master / Complete PDF Generator:** Merge **both images and imported PDFs** in chronological order into a single **Master PDF** for a specific Day, an entire Week, or the complete Course.

---

## 2. Core User Flow

```mermaid
flowchart TD
    Upload["Upload Routine (Camera / Gallery)"] --> Gemini["Gemini Extracts Weekly Timetable JSON"]
    Gemini --> Review["Review & Confirm Timetable"]
    Review --> SaveDB["Save Schedule & Auto-Create Course Folders"]

    SaveDB --> Home["Home Dashboard (Quick Add + Course Folders)"]
    Home --> AddChoice["Take Photo  |  Import from Gallery  |  Import PDF"]
    AddChoice --> Recommend["Recommend Top 5-6 Course Folders (Ranked by Nearest Time in Weekly Schedule)"]
    Recommend --> AutoFile["Save to Selected: Course -> Week Folder -> Date Folder"]
    AutoFile --> Browse["Browse & Read Images + PDFs Inside Folder"]
    Browse --> MasterPDF["Generate Master PDF (Merges Images + Imported PDFs)"]
    MasterPDF --> Share["Preview, Save, or Share Master PDF"]
```

---

## 3. Feature Breakdown

### 3.1 Routine Upload & Gemini Timetable Extraction
- **Upload Routine:** Choose a routine screenshot/photo from the gallery or take a photo of a printed timetable.
- **Gemini Multimodal Extraction:** Sends the routine image to the **Gemini API** (`gemini-2.5-flash`) with a strict JSON schema prompt to extract:
  - `courseName` (e.g., `"Data Structures"`)
  - `dayOfWeek` (`1` = Monday through `7` = Sunday)
  - `startTime` (`"10:00"` in 24-hour format)
  - `endTime` (`"11:00"` in 24-hour format)
  - `room` (optional, e.g., `"Room 304"`)
- **Review & Edit Screen:** Displays the extracted weekly timetable grouped by day so the student can verify, edit, add, or remove any slot before confirming.
- **Automatic Folder Creation:** Confirming the timetable automatically creates a color-coded folder for every unique course in the routine.

### 3.2 Time-Based Course Recommendations (Simple & Fast)
- Whenever you take a photo, import from the gallery, or import a PDF, the app compares the current day and time against your weekly schedule and ranks your courses by **nearest scheduled time**:
  - A class currently in session has distance `0` and appears **#1 at the top**.
  - The remaining slots are filled with the **next closest classes from your weekday schedule** (showing the **top 5–6 recommended course folders** at the top, followed by the rest of your courses if needed).
- One tap on any recommended folder saves the photo(s) or PDF directly into that course's **Week -> Date** folder—no complicated grace-window rules or rigid auto-locking.

### 3.3 Three Resource Input Options (Photos + PDFs)
- **Option 1 — Take Photo:** In-app camera (`react-native-vision-camera`) with flash toggle and multi-shot support for snapping consecutive whiteboard slides.
- **Option 2 — Import from Gallery:** Multi-select gallery picker (`react-native-image-picker`) to pull existing lecture photos into the active folder.
- **Option 3 — Import PDF Document:** Document picker (`@react-native-documents/picker`) filtered to `application/pdf` so students can pull PDFs received on WhatsApp, Telegram, or Downloads directly into the active class's **Week -> Date** folder (or into any specific Date/Week folder they are currently browsing).
- **Auto-Filing Directory Structure:** Every image and PDF is copied into app-private storage so files never break if the user later clears their gallery or Downloads folder:
  ```text
  Courses/
  └── Data Structures/
      ├── Week 1 (Aug 04 – Aug 10)/
      │   ├── 2026-08-04 (Tue)/
      │   │   ├── snap_101502.jpg
      │   │   ├── snap_102814.jpg
      │   │   └── Lecture_01_Slides.pdf
      │   └── 2026-08-06 (Thu)/
      │       └── Trees_Handout.pdf
      └── Week 2 (Aug 11 – Aug 17)/
          └── 2026-08-11 (Tue)/
              └── snap_100512.jpg
  ```
- **Week Calculation:** Weeks are calculated automatically from the semester start date (defaulting to the Monday of the week the routine was uploaded, editable in Settings).

### 3.4 Unified Folder Browser & In-App Reader
- **Course -> Week -> Date Drill-Down:**
  - **Course Screen:** Lists all **Week folders** with total item count (e.g., *8 photos, 2 PDFs*) and date count.
  - **Week Screen:** Lists all **Date folders** inside that week (e.g., *Tue, Aug 4 — 4 photos, 1 PDF*).
  - **Date Screen:** Mixed resource list/grid showing photo thumbnails and clearly labeled PDF cards (filename + file size/page count).
- **In-App Viewers:**
  - **Photo Viewer:** Full-screen pinch-to-zoom viewer with optional caption/note editing.
  - **PDF Reader:** Built-in PDF reader (`react-native-pdf`) with smooth vertical scrolling, pinch-to-zoom, and page indicator so students can read WhatsApp PDFs and generated Master PDFs without leaving the app.
- **Resource Management:** Rename PDF titles, add notes/captions, move an item to another Course/Date, or delete with confirmation.

### 3.5 Master / Complete PDF Generator (Images + Imported PDFs Merged)
- Available via a prominent **Generate Master PDF** button at all three levels:
  1. **Day Master PDF:** Merges all photos + imported PDFs from a single date folder in chronological order.
  2. **Week Master PDF:** Merges every date folder in that week with clean date divider pages.
  3. **Course Master PDF:** Merges the entire course (or user-selected weeks/dates) into one complete semester study book with a cover header, week dividers, and date dividers.
- **How Merging Works Offline (`pdf-lib`):**
  1. Creates a new master `PDFDocument` in memory.
  2. Adds clean A4 section header pages (Course name, Week range, Date).
  3. For each **Image** resource: embeds the JPEG/PNG scaled cleanly to fit A4 margins with an optional caption footer.
  4. For each **PDF** resource: loads the imported PDF bytes (`PDFDocument.load`) and copies every original page directly into the master PDF (`copyPages`), preserving full vector text sharpness and formatting.
  5. Saves the merged Master PDF to app cache via `react-native-fs`, allowing instant in-app preview or sharing via `react-native-share`.

---

## 4. Screens & Navigation Map (React Navigation)

```mermaid
flowchart TD
    Root["Root Stack Navigator"] --> Tabs["Bottom Tab Navigator"]
    Root --> RoutineUpload["Upload & Extract Routine Screen"]
    Root --> RoutineReview["Review Timetable Screen"]
    Root --> CourseDetail["Course Weeks Screen"]
    Root --> WeekDetail["Week Dates Screen"]
    Root --> DateDetail["Date Resources Screen (Photos + PDFs)"]
    Root --> Camera["In-App Camera Screen"]
    Root --> PdfViewer["In-App PDF Reader Screen"]

    Tabs --> HomeTab["Home (Quick Add + Courses)"]
    Tabs --> TimetableTab["Weekly Timetable"]
    Tabs --> SettingsTab["Routine & Settings"]
```

### Screen Summary
1. **Home (`HomeScreen.tsx`)**
   - **Quick Add Bar:** Three direct buttons — **Take Photo**, **Import from Gallery**, and **Import PDF**.
   - **Suggested Folders Strip:** Top 5–6 course folders ranked by nearest time in your weekday schedule so your current or closest class is always right at the top.
   - **All Course Folders Grid:** All courses from the routine with photo & PDF counts.
2. **Weekly Timetable (`TimetableScreen.tsx`)**
   - Day-by-day strip (Mon–Sun) highlighting today's classes; tapping a class opens its Course folder.
3. **Upload & Review Routine (`UploadRoutineScreen.tsx`, `ReviewTimetableScreen.tsx`)**
   - Upload timetable image -> Gemini extraction -> review/edit slots -> confirm and auto-create Course folders.
4. **Course -> Week -> Date Screens (`CourseDetailScreen.tsx`, `WeekDetailScreen.tsx`, `DateDetailScreen.tsx`)**
   - Clean folder hierarchy with breadcrumb header, **Add Photo / Gallery / PDF** actions scoped to that folder, and **Generate Master PDF** at every level.
5. **In-App Camera (`CameraScreen.tsx`)**
   - Full-screen camera with flash toggle, multi-shot counter, and a quick **Save To Folder** picker showing the **top 5–6 nearest-time course folders** at the top.
6. **In-App PDF Reader (`PdfViewerScreen.tsx`)**
   - Smooth viewer for both imported WhatsApp PDFs and newly generated Master PDFs, with a **Share** button in the header.
7. **Settings (`SettingsScreen.tsx`)**
   - Gemini API key configuration, semester start date (Week 1 anchor), and routine re-upload.

---

## 5. Technical Stack & Libraries (React Native CLI + TypeScript)

| Layer | Package / Tool |
|---|---|
| Framework | React Native (CLI) + TypeScript |
| Navigation | `@react-navigation/native`, `@react-navigation/native-stack`, `@react-navigation/bottom-tabs`, `react-native-screens`, `react-native-safe-area-context` |
| LLM Routine Extraction | Gemini API (`gemini-2.5-flash` via REST `fetch` with structured JSON output) |
| Local Database | `react-native-sqlite-storage` |
| Camera Capture | `react-native-vision-camera` |
| Gallery Import | `react-native-image-picker` (multi-select enabled) |
| PDF Document Picker | `@react-native-documents/picker` (import PDFs from WhatsApp / Downloads / Files) |
| In-App PDF Reader | `react-native-pdf` + `react-native-blob-util` |
| Master PDF Merger | `pdf-lib` (merges JPEG/PNG images + existing PDF pages into one Master PDF, 100% offline) |
| Folder & File Storage | `react-native-fs` (manages `courses/<courseId>/week_<n>/<YYYY-MM-DD>/` directories) |
| Share Sheet | `react-native-share` |
| Icons | `react-native-vector-icons` |

---

## 6. Database Schema (SQLite)

### Table 1: `courses`
| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Unique course ID |
| `name` | `TEXT NOT NULL UNIQUE` | Extracted course name (e.g., `"Operating Systems"`) |
| `color` | `TEXT NOT NULL` | Auto-assigned accent color hex |
| `created_at` | `INTEGER NOT NULL` | Epoch ms |

### Table 2: `timetable_slots`
| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Slot ID |
| `course_id` | `INTEGER NOT NULL` | FK -> `courses(id)` (`ON DELETE CASCADE`) |
| `day_of_week` | `INTEGER NOT NULL` | `1` (Mon) through `7` (Sun) |
| `start_minutes` | `INTEGER NOT NULL` | Minutes since midnight (e.g., `10:00` = `600`) |
| `end_minutes` | `INTEGER NOT NULL` | Minutes since midnight (e.g., `11:00` = `660`) |
| `room` | `TEXT` | Optional room/location |

### Table 3: `course_resources`
| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | Resource ID |
| `course_id` | `INTEGER NOT NULL` | FK -> `courses(id)` (`ON DELETE CASCADE`) |
| `resource_type` | `TEXT NOT NULL` | `'image'` or `'pdf'` |
| `title` | `TEXT NOT NULL` | Display name (e.g., `"Unit 3 Slides.pdf"` or `"Whiteboard 10:15 AM"`) |
| `week_number` | `INTEGER NOT NULL` | Calculated semester week (e.g., `1`, `2`, `3`) |
| `week_label` | `TEXT NOT NULL` | e.g., `"Week 1 (Aug 04 – Aug 10)"` |
| `date_key` | `TEXT NOT NULL` | ISO date string `"YYYY-MM-DD"` (groups into date folders) |
| `file_path` | `TEXT NOT NULL` | App-private file path inside `courses/<courseId>/week_<n>/<date_key>/` |
| `file_size` | `INTEGER NOT NULL DEFAULT 0` | File size in bytes |
| `caption` | `TEXT NOT NULL DEFAULT ''` | Optional student note |
| `created_at` | `INTEGER NOT NULL` | Exact epoch ms (used for chronological ordering in folder & Master PDF) |

### Table 4: `app_settings`
| Column | Type | Notes |
|---|---|---|
| `key` | `TEXT PRIMARY KEY` | e.g., `semester_start_date`, `gemini_api_key` |
| `value` | `TEXT NOT NULL` | Stored setting value |

---

## 7. Gemini Extraction Prompt & JSON Contract

When the user uploads a routine image, `geminiRoutineService.ts` sends the base64-encoded image to Gemini (`gemini-2.5-flash`) with `responseMimeType: "application/json"` requesting:

```json
{
  "slots": [
    {
      "courseName": "Data Structures",
      "dayOfWeek": 1,
      "startTime": "09:00",
      "endTime": "10:00",
      "room": "LH-2"
    }
  ]
}
```

- **Validation & Normalization:** Trims whitespace, merges case-variant course names (e.g., `"DSA"` / `"dsa"`), validates `startTime < endTime`, and displays everything on the **Review Timetable** screen before saving.
- **API Key Safety:** Read from `.env` (git-ignored) or entered in Settings; never committed to version control.

---

## 8. Project Folder Structure

```text
CSX_TASX_2/
├── PLAN.md
├── package.json
├── tsconfig.json
├── App.tsx
├── android/
└── src/
    ├── types/
    │   ├── models.ts                  # Course, TimetableSlot, CourseResource, WeekGroup, DateGroup
    │   └── navigation.ts              # Typed React Navigation params
    ├── constants/
    │   └── colors.ts                  # Light/Dark theme + course accent palette
    ├── db/
    │   └── database.ts                # SQLite setup, timetable queries, week/date resource queries
    ├── services/
    │   ├── geminiRoutineService.ts    # Gemini multimodal routine extraction
    │   ├── courseRecommender.ts       # Ranks top 5-6 nearest-time courses from weekday schedule
    │   ├── folderStorage.ts           # Physical Course/Week/Date folder creation & file copy/delete
    │   └── masterPdfGenerator.ts      # pdf-lib Master PDF merger (Images + Imported PDFs) + Share Sheet
    ├── utils/
    │   └── dateWeekUtils.ts           # Week number, week label, YYYY-MM-DD, 12h/24h time helpers
    ├── navigation/
    │   └── AppNavigator.tsx           # Stack + Bottom Tab navigation
    ├── components/
    │   ├── RecommendedFoldersSheet.tsx # Top 5-6 nearest-time course folder picker after capture/import
    │   ├── CourseFolderCard.tsx       # Course folder card (photo + PDF counts)
    │   ├── WeekFolderRow.tsx          # Week folder row with item & date counts
    │   ├── DateFolderRow.tsx          # Date folder row with thumbnails & PDF badge
    │   ├── ResourceCard.tsx           # Unified card for both Photo and PDF items
    │   ├── TimetableSlotCard.tsx      # Class slot item for Weekly Timetable
    │   └── ImageZoomModal.tsx         # Full-screen photo viewer
    └── screens/
        ├── HomeScreen.tsx
        ├── TimetableScreen.tsx
        ├── UploadRoutineScreen.tsx
        ├── ReviewTimetableScreen.tsx
        ├── CourseDetailScreen.tsx     # Lists Week folders + Course Master PDF button
        ├── WeekDetailScreen.tsx       # Lists Date folders + Week Master PDF button
        ├── DateDetailScreen.tsx       # Lists Photos & PDFs + Day Master PDF button
        ├── CameraScreen.tsx           # In-app camera with active course auto-tagging
        ├── PdfViewerScreen.tsx        # In-app PDF reader for imported & Master PDFs
        └── SettingsScreen.tsx
```

---

## 9. Implementation Milestones

1. **Milestone 1 — Project Scaffold & Dependencies:** Initialize React Native CLI TypeScript project and install React Navigation, SQLite, Vision Camera, Image Picker, Document Picker, PDF Reader, `pdf-lib`, FS, Share, and Vector Icons.
2. **Milestone 2 — Database, Folder Storage & Time Ranking:** Implement SQLite schema (`courses`, `timetable_slots`, `course_resources`), `dateWeekUtils.ts`, `folderStorage.ts`, and `courseRecommender.ts` (top 5–6 nearest-time course ranking).
3. **Milestone 3 — Gemini Routine Extraction Flow:** Build `geminiRoutineService.ts`, `UploadRoutineScreen`, and `ReviewTimetableScreen` that auto-creates Course folders on confirmation.
4. **Milestone 4 — Home, Timetable & Resource Import Flow:** Build `HomeScreen` (**Take Photo** / **Import from Gallery** / **Import PDF** + recommended folders), `TimetableScreen`, `CameraScreen`, and `RecommendedFoldersSheet`.
5. **Milestone 5 — Course -> Week -> Date Browser, Readers & Master PDF:** Build `CourseDetailScreen`, `WeekDetailScreen`, `DateDetailScreen`, `ImageZoomModal`, `PdfViewerScreen`, and `masterPdfGenerator.ts` (merging images + imported PDFs for Day, Week, or full Course).
6. **Milestone 6 — Verification & Edge Cases:** Handle encrypted/corrupted PDFs gracefully during merge, offline mode (only routine upload needs internet), and TypeScript verification (`npx tsc --noEmit`).

---

## 10. Edge Cases Covered
- **Password-protected or corrupted imported PDFs:** If an imported PDF is encrypted or unreadable during Master PDF generation, skip it cleanly with a clear warning banner telling the user which file couldn't be merged, while still generating the rest of the Master PDF.
- **Large Master PDFs:** Show a progress indicator while merging multi-week courses and downscale oversized camera images before embedding so memory stays safe on mid-range Android phones.
- **WhatsApp / Downloads cleanup:** Because imported PDFs and gallery photos are copied into app-private storage on import, deleting the original file from WhatsApp or Downloads will never break your semester folders.
- **Fewer than 5–6 courses in routine:** If a student has fewer than 5 courses total, simply show all their courses ranked by nearest scheduled time.
- **Offline in classrooms:** Only the one-time **Routine Upload** calls Gemini. Nearest-time folder recommendations, camera capture, gallery/PDF import, in-app reading, and Master PDF merging all work **100% offline**.
