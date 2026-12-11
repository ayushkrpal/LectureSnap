# LectureSnap — Setup & Usage Guide

**LectureSnap** is a React Native Android app that turns your weekly class routine into an organized semester resource vault. Upload your timetable once, let Gemini extract your weekly schedule and create course folders, then snap photos, import gallery images, or import PDFs (such as WhatsApp handouts) into automatic **Course -> Week -> Date** folders—and merge them into a **Master PDF** anytime.

---

## 1. Prerequisites

To build and run this React Native Android app on your phone or emulator:

1. **Node.js** `>= 22.11` (already installed)
2. **JDK 17** (Java Development Kit 17)
3. **Android Studio** with:
   - Android SDK Platform 35
   - Android SDK Build-Tools
   - Android SDK Platform-Tools (`adb`)
4. **Environment Variables (Windows):**
   - Set `ANDROID_HOME` to `C:\Users\<YourUsername>\AppData\Local\Android\Sdk`
   - Add `%ANDROID_HOME%\platform-tools` to your system `PATH`
5. **Gemini API Key** (free from [Google AI Studio](https://aistudio.google.com/apikey)) — needed only for extracting your weekly timetable image.

---

## 2. How to Start the App (Quick Start — App Already Installed on Pixel 7)

The app is already built and installed on the **Pixel 7** emulator, so starting it takes about a minute and needs **no rebuild**.

**Step 1 — Start the emulator**
1. Open **Android Studio**.
2. Click **More Actions -> Virtual Device Manager** (or **View -> Tool Windows -> Device Manager** if a project is open).
3. Click the **Play** button next to **Pixel 7** (Android 15.0, API 35).
4. Wait until the Android home screen appears.

**Step 2 — Start Metro in the VS Code terminal**
1. Open the folder `C:\Users\ayush\Downloads\CSX_TASX_2` in VS Code (**File -> Open Folder**).
2. Open a terminal: **Terminal -> New Terminal** (or press ``Ctrl + ` ``). It already starts in the project folder.
3. Run this and leave the terminal running:
```powershell
npx react-native start
```

**Step 3 — Connect and open the app** (in a **second** VS Code terminal: click the **+** icon in the terminal panel, or use **Split Terminal**):
```powershell
C:\Users\ayush\AppData\Local\Android\Sdk\platform-tools\adb.exe reverse tcp:8081 tcp:8081
C:\Users\ayush\AppData\Local\Android\Sdk\platform-tools\adb.exe shell am start -n com.lecturesnap/.MainActivity
```
The first load takes up to ~30 seconds while Metro bundles the app. You can also just tap the **LectureSnap** icon on the emulator after running the `reverse` command.

**Tips**
- **Reload the app** after code changes: click inside the Metro terminal in VS Code and press `r`.
- **Add test images/PDFs to the emulator:** drag and drop files from your PC onto the emulator window (they land in the **Downloads** folder).
- **"Unable to load script" red screen:** Metro isn't running or the `adb reverse` command wasn't run — redo Steps 2 and 3, then press `r`.
- **Stopping:** click inside the Metro terminal and press `Ctrl + C` (or click the trash-can icon), then close the emulator window.

### Full Rebuild (only needed after native/package changes or on a new device)
Run these in the VS Code terminal (project folder):
```powershell
npm install --legacy-peer-deps
npx react-native start
# in a second VS Code terminal (click +):
npm run android
```

---

## 3. Demo Helper Commands (Emulator)

Run these in the VS Code terminal while the emulator is running. First, paste this line once per terminal so the shorter `& $adb` commands below work:
```powershell
$adb = "C:\Users\ayush\AppData\Local\Android\Sdk\platform-tools\adb.exe"
```

**Add photos or PDFs to the emulator**
- Drag and drop files from File Explorer onto the emulator window. They are saved to the emulator's **Downloads** folder.
- Or copy a file with a command (change the first path to your file):
  ```powershell
  & $adb push "C:\path\to\routine.jpg" /sdcard/Download/
  ```

**Make new files show up in the gallery picker** (run after every drag and drop or push; files are copied but not shown until this runs):
```powershell
& $adb shell content call --method scan_volume --uri content://media --arg external_primary
```

**See which files are on the emulator**
```powershell
& $adb shell ls /sdcard/Download /sdcard/Pictures
```

**Connect the app to Metro** (run after every emulator start):
```powershell
& $adb reverse tcp:8081 tcp:8081
```

**Open, close, or restart the app**
```powershell
& $adb shell am start -n com.lecturesnap/.MainActivity      # open
& $adb shell am force-stop com.lecturesnap                  # close
```

**Reload the app** after code changes: press `r` in the Metro terminal. Open the developer menu: press `d` in the Metro terminal.

**Check the emulator is connected**
```powershell
& $adb devices
```

**Start fresh for a clean demo** (deletes all app data on the emulator: courses, timetable, photos, PDFs, and the saved Gemini key):
```powershell
& $adb shell pm clear com.lecturesnap
```
This also resets the Metro address. If you then see "Unable to load script", press `d` in the Metro terminal -> **Settings** -> **Debug server host & port for device** -> enter `localhost:8081`, go back, and press `r`.

> Suggested demo order: Settings (paste Gemini key) -> Upload Routine -> Review and confirm timetable -> Take Photo / Gallery / Import PDF -> pick a recommended folder -> browse Course -> Week -> Date -> Generate Master PDF -> Share.

---

## 4. How to Test Every Feature

### Step A — Add Your Gemini API Key
1. Open the **Settings** tab at the bottom.
2. Paste your **Gemini API Key** and/or your **Groq API Key** (free at [console.groq.com](https://console.groq.com/keys)) and tap **Save Settings**. If both are saved, Gemini is tried first and Groq is used automatically when Gemini is busy or fails.
3. (Optional) Adjust the **Semester Start Date** if you want Week 1 to start on a specific date.

### Step B — Upload Your Routine & Auto-Create Course Folders
1. Go to the **Courses** tab (or **Timetable** tab) and tap **Upload Routine**.
2. Choose a screenshot/photo of your weekly class routine from your gallery (or take a photo of a printed timetable).
3. Tap **Extract Timetable with Gemini**.
4. Review the extracted weekly slots on the **Review Timetable** screen (you can edit course names, days, times, or add/remove slots).
5. Tap **Confirm Timetable & Create Folders** — all unique course folders are automatically created on the **Courses** screen, and your schedule appears in the **Timetable** tab.

### Step C — Snap Photos, Import Gallery Images, or Import PDFs
From the **Courses** home screen, use the three quick buttons at the top:
- **Take Photo:** Opens the in-app camera with flash toggle and multi-shot capture (tap the shutter multiple times for several whiteboard slides, then tap **Save**).
- **Gallery:** Multi-select existing lecture photos from your phone's gallery.
- **Import PDF:** Pick one or more PDF files from **WhatsApp Documents**, **Downloads**, or **Files**.

Right after capturing or importing, the **Save to Course Folder** sheet pops up with the **top 5–6 nearest-time course folders** from your weekday schedule ranked at the top (with any currently running class ranked #1). Tap a course folder and everything is automatically saved under:
```text
Course -> Week N (Start - End) -> Date (YYYY-MM-DD)
```

### Step D — Browse Folders & Read Photos + PDFs In-App
1. Tap any **Course Folder** on the home screen to see its **Week** folders.
2. Tap a **Week** folder to see its **Date** folders.
3. Tap a **Date** folder to view all photos and imported PDFs from that day:
   - Tap any **photo** to open the full-screen zoom viewer and add/edit a title or note.
   - Tap any **PDF** to read it directly inside the built-in PDF viewer.
   - You can also add more photos or PDFs directly into that specific date folder using the buttons at the top.

### Step E — Generate a Master PDF (Photos + Imported PDFs Merged)
You can generate a **Master PDF** at any of the three folder levels:
- **Single Day:** Open a **Date** folder -> tap **Generate Master PDF for This Day**.
- **Entire Week:** Open a **Week** folder -> tap **Generate Master PDF for This Week**.
- **Complete Course:** Open a **Course** folder -> tap **Generate Complete Course PDF**.

LectureSnap merges **both your photos AND all pages of your imported PDF documents** in chronological order with clean cover and Week/Date divider pages, opens the Master PDF right inside the app, and lets you tap the **Share** icon in the top-right corner to send it via WhatsApp, email, or Google Drive.

---

## 5. Verification Commands

- **TypeScript type-check:**
  ```powershell
  npx tsc --noEmit
  ```
- **Run unit tests:**
  ```powershell
  npm test
  ```
