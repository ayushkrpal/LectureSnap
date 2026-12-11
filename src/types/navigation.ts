import {ExtractedSlot, FolderCategory, FolderLayout} from './models';

export type TabParamList = {
  Home: undefined;
  Timetable: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  FolderHub: {
    category: FolderCategory;
    title: string;
  };
  Tools: undefined;
  DocumentScanner: undefined;
  UnitConverter: undefined;
  UploadRoutine: undefined;
  ReviewTimetable: {
    extractedSlots: ExtractedSlot[];
  };
  CourseDetail: {
    courseId: number;
    courseName: string;
    courseColor: string;
    folderLayout?: FolderLayout;
  };
  WeekDetail: {
    courseId: number;
    courseName: string;
    courseColor: string;
    weekNumber: number;
    weekLabel: string;
  };
  DateDetail: {
    courseId: number;
    courseName: string;
    courseColor: string;
    weekNumber: number;
    weekLabel: string;
    dateKey: string;
  };
  Camera: {
    preselectedCourseId?: number;
    targetDateKey?: string;
    targetWeekNumber?: number;
    targetWeekLabel?: string;
    manualMode?: boolean;
  };
  PdfViewer: {
    filePath: string;
    title: string;
  };
};
