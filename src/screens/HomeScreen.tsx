import React, {useCallback, useState} from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {CourseSlotsModal} from '../components/CourseSlotsModal';
import {
  EmptyState,
  ProgressBar,
  SegmentedControl,
} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  CourseAttendanceSummary,
  getAllTimetableSlots,
  getAttendanceSummaryByCourse,
  getCoursesWithStats,
  getOrInitSemesterStartDate,
  getSetting,
  setSetting,
} from '../db/database';
import {CourseWithStats} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {
  countScheduledClassesByCourse,
  formatDateKeyFriendly,
  toDateKey,
} from '../utils/dateWeekUtils';

export const HomeScreen: React.FC = () => {
  const theme = useAppTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const [activeTab, setActiveTab] = useState<'folders' | 'attendance'>(
    'folders',
  );
  const [courseFolders, setCourseFolders] = useState<CourseWithStats[]>([]);
  const [otherFolders, setOtherFolders] = useState<CourseWithStats[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<
    Record<number, CourseAttendanceSummary>
  >({});
  const [weeklySlotCounts, setWeeklySlotCounts] = useState<
    Record<number, number>
  >({});
  const [scheduledClassCounts, setScheduledClassCounts] = useState<
    Record<number, number>
  >({});
  const [semesterStartDate, setSemesterStartDate] = useState<string>('');
  const [rollNumber, setRollNumber] = useState<string>('24MI3FP34');
  const [rollModalVisible, setRollModalVisible] = useState(false);
  const [rollDraft, setRollDraft] = useState('');
  const [selectedSlotCourse, setSelectedSlotCourse] =
    useState<CourseWithStats | null>(null);

  const loadData = useCallback(async () => {
    const semStart = await getOrInitSemesterStartDate();
    const todayKey = toDateKey(new Date());
    const [coursesStats, othersStats, slots, attSummary, savedRoll] =
      await Promise.all([
        getCoursesWithStats('course'),
        getCoursesWithStats('other'),
        getAllTimetableSlots(),
        getAttendanceSummaryByCourse(semStart, todayKey),
        getSetting('roll_number'),
      ]);
    const slotCounts: Record<number, number> = {};
    slots.forEach(s => {
      slotCounts[s.courseId] = (slotCounts[s.courseId] ?? 0) + 1;
    });
    const scheduledCounts = countScheduledClassesByCourse(slots, semStart);
    setCourseFolders(coursesStats);
    setOtherFolders(othersStats);
    setSemesterStartDate(semStart);
    setRollNumber(savedRoll?.trim() || '24MI3FP34');
    setAttendanceSummary(attSummary);
    setWeeklySlotCounts(slotCounts);
    setScheduledClassCounts(scheduledCounts);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const openRollEditor = () => {
    setRollDraft(rollNumber);
    setRollModalVisible(true);
  };

  const saveRollNumber = async () => {
    const next = rollDraft.trim() || '24MI3FP34';
    await setSetting('roll_number', next);
    setRollNumber(next);
    setRollModalVisible(false);
  };

  const getStatusColor = (percent: number | null) => {
    if (percent === null) {
      return {bg: theme.surfaceMuted, fg: theme.textMuted};
    }
    if (percent >= 75) {
      return {bg: theme.successSoft, fg: theme.success};
    }
    if (percent >= 60) {
      return {bg: theme.warningSoft, fg: theme.warning};
    }
    return {bg: theme.dangerSoft, fg: theme.danger};
  };

  const courseFileCount = courseFolders.reduce(
    (sum, c) => sum + c.photoCount + c.pdfCount,
    0,
  );
  const otherFileCount = otherFolders.reduce(
    (sum, c) => sum + c.photoCount + c.pdfCount,
    0,
  );

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      {/* Top App Header */}
      <View
        style={[
          styles.header,
          {backgroundColor: theme.surface, borderBottomColor: theme.border},
        ]}>
        <View style={styles.brandRow}>
          <View
            style={[
              styles.logoBadge,
              {
                backgroundColor: theme.ink,
              },
            ]}>
            <Icon
              name="book-open-page-variant-outline"
              size={17}
              color={theme.isDark ? '#111111' : '#FFFFFF'}
            />
          </View>
          <Text style={[styles.appTitle, {color: theme.textPrimary}]}>
            LectureSnap
          </Text>
        </View>

        <Pressable
          onPress={openRollEditor}
          style={({pressed}) => [
            styles.rollBadge,
            {
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}>
          <Text style={[styles.rollBadgeText, {color: theme.textPrimary}]}>
            {rollNumber}
          </Text>
        </Pressable>
      </View>

      {/* Greeting + Segmented Control */}
      <View style={styles.topSection}>
        <Text style={[styles.greetingTitle, {color: theme.textPrimary}]}>
          {activeTab === 'folders' ? 'Your learning space.' : 'Attendance'}
        </Text>
        <Text style={[styles.greetingSub, {color: theme.textSecondary}]}>
          {activeTab === 'folders'
            ? 'Everything from your lectures, organized.'
            : 'Track your academic progress.'}
        </Text>

        <View style={styles.segmentWrap}>
          <SegmentedControl
            value={activeTab}
            onChange={next => {
              setActiveTab(next);
              loadData();
            }}
            options={[
              {
                key: 'folders',
                label: 'Folders',
                icon: 'folder-outline',
              },
              {
                key: 'attendance',
                label: 'Attendance',
                icon: 'check-circle-outline',
              },
            ]}
          />
        </View>
      </View>

      {activeTab === 'folders' ? (
        <ScrollView
          contentContainerStyle={styles.hubContainer}
          showsVerticalScrollIndicator={false}>
          {/* Folder Box 1: Course Folders (Fixed, schedule-driven) */}
          <Pressable
            onPress={() =>
              navigation.navigate('FolderHub', {
                category: 'course',
                title: 'Course Folders',
              })
            }
            style={({pressed}) => [
              styles.folderWrapper,
              {opacity: pressed ? 0.82 : 1},
            ]}>
            <View
              style={[
                styles.folderTab,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}>
              <View
                style={[styles.folderTabDot, {backgroundColor: theme.primary}]}
              />
              <Text style={[styles.folderTabLabel, {color: theme.textSecondary}]}>
                Schedule-driven
              </Text>
            </View>
            <View
              style={[
                styles.folderBox,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <View style={styles.folderTopRow}>
                <View
                  style={[
                    styles.folderIconBox,
                    {backgroundColor: theme.primarySoft},
                  ]}>
                  <Icon
                    name="folder-outline"
                    size={24}
                    color={theme.primary}
                  />
                </View>
                <Icon
                  name="chevron-right"
                  size={20}
                  color={theme.textMuted}
                />
              </View>

              <Text style={[styles.folderTitle, {color: theme.textPrimary}]}>
                Course Folders
              </Text>
              <Text style={[styles.folderDesc, {color: theme.textSecondary}]}>
                Your classes, organized automatically.
              </Text>

              <View
                style={[
                  styles.folderDivider,
                  {backgroundColor: theme.border},
                ]}
              />

              <View style={styles.folderMetaRow}>
                <Text style={[styles.folderMetaPrimary, {color: theme.textPrimary}]}>
                  {courseFolders.length}{' '}
                  {courseFolders.length === 1 ? 'course' : 'courses'}
                </Text>
                <Text style={[styles.folderMetaDot, {color: theme.textMuted}]}>
                  •
                </Text>
                <Text style={[styles.folderMetaSub, {color: theme.textSecondary}]}>
                  {courseFileCount} {courseFileCount === 1 ? 'file' : 'files'}
                </Text>
              </View>
            </View>
          </Pressable>

          {/* Folder Box 2: Others (Flexible, user-created folders) */}
          <Pressable
            onPress={() =>
              navigation.navigate('FolderHub', {
                category: 'other',
                title: 'Others',
              })
            }
            style={({pressed}) => [
              styles.folderWrapper,
              {opacity: pressed ? 0.82 : 1},
            ]}>
            <View
              style={[
                styles.folderTab,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}>
              <View
                style={[styles.folderTabDot, {backgroundColor: theme.teal}]}
              />
              <Text style={[styles.folderTabLabel, {color: theme.textSecondary}]}>
                Custom space
              </Text>
            </View>
            <View
              style={[
                styles.folderBox,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <View style={styles.folderTopRow}>
                <View
                  style={[
                    styles.folderIconBox,
                    {backgroundColor: theme.tealSoft},
                  ]}>
                  <Icon
                    name="folder-plus-outline"
                    size={24}
                    color={theme.teal}
                  />
                </View>
                <Icon
                  name="chevron-right"
                  size={20}
                  color={theme.textMuted}
                />
              </View>

              <Text style={[styles.folderTitle, {color: theme.textPrimary}]}>
                Others
              </Text>
              <Text style={[styles.folderDesc, {color: theme.textSecondary}]}>
                Projects, lab manuals and personal notes.
              </Text>

              <View
                style={[
                  styles.folderDivider,
                  {backgroundColor: theme.border},
                ]}
              />

              <View style={styles.folderMetaRow}>
                <Text style={[styles.folderMetaPrimary, {color: theme.textPrimary}]}>
                  {otherFolders.length}{' '}
                  {otherFolders.length === 1 ? 'folder' : 'folders'}
                </Text>
                <Text style={[styles.folderMetaDot, {color: theme.textMuted}]}>
                  •
                </Text>
                <Text style={[styles.folderMetaSub, {color: theme.textSecondary}]}>
                  {otherFileCount} {otherFileCount === 1 ? 'file' : 'files'}
                </Text>
              </View>
            </View>
          </Pressable>

          {/* Box 3: Tools (Student Toolbox) */}
          <Pressable
            onPress={() => navigation.navigate('Tools')}
            style={({pressed}) => [
              styles.folderWrapper,
              {opacity: pressed ? 0.82 : 1},
            ]}>
            <View
              style={[
                styles.folderTab,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                },
              ]}>
              <View
                style={[styles.folderTabDot, {backgroundColor: theme.purple}]}
              />
              <Text style={[styles.folderTabLabel, {color: theme.textSecondary}]}>
                Toolbox
              </Text>
            </View>
            <View
              style={[
                styles.folderBox,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <View style={styles.folderTopRow}>
                <View
                  style={[
                    styles.folderIconBox,
                    {backgroundColor: theme.purpleSoft},
                  ]}>
                  <Icon
                    name="toolbox-outline"
                    size={24}
                    color={theme.purple}
                  />
                </View>
                <Icon
                  name="chevron-right"
                  size={20}
                  color={theme.textMuted}
                />
              </View>

              <Text style={[styles.folderTitle, {color: theme.textPrimary}]}>
                Tools
              </Text>
              <Text style={[styles.folderDesc, {color: theme.textSecondary}]}>
                Day-to-day utilities built for students.
              </Text>
            </View>
          </Pressable>
        </ScrollView>
      ) : (
        <FlatList
          data={courseFolders}
          keyExtractor={item => `att_${item.id}`}
          contentContainerStyle={styles.attendanceList}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <EmptyState
              icon="check-circle-outline"
              title="No courses yet."
              description="Upload your weekly routine from the Timetable tab, then tick classes as you attend them."
              actionLabel="Upload Routine"
              onActionPress={() => navigation.navigate('UploadRoutine')}
            />
          }
          renderItem={({item}) => {
            const info = attendanceSummary[item.id];
            const attended = info?.attendedCount ?? 0;
            const lastDate = info?.lastAttendedDate ?? null;
            const perWeek = weeklySlotCounts[item.id] ?? 0;
            const totalForCourse = scheduledClassCounts[item.id] ?? 0;
            const todayKey = toDateKey(new Date());
            const semesterNotStarted =
              semesterStartDate !== '' && todayKey < semesterStartDate;
            const classesNotStarted =
              semesterNotStarted || (perWeek > 0 && totalForCourse === 0);
            const percent =
              !classesNotStarted && totalForCourse > 0
                ? Math.min(100, Math.round((attended / totalForCourse) * 100))
                : null;
            const status = getStatusColor(percent);

            return (
              <Pressable
                onPress={() => setSelectedSlotCourse(item)}
                style={({pressed}) => [
                  styles.attendanceCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}>
                <View style={styles.attendanceTopRow}>
                  <View style={styles.attendanceTitleWrap}>
                    <View
                      style={[
                        styles.courseDot,
                        {backgroundColor: item.color},
                      ]}
                    />
                    <Text
                      style={[
                        styles.attendanceCourseName,
                        {color: theme.textPrimary},
                      ]}
                      numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>

                  {classesNotStarted ? (
                    <View
                      style={[
                        styles.statusPill,
                        {backgroundColor: theme.warningSoft},
                      ]}>
                      <View
                        style={[
                          styles.statusDot,
                          {backgroundColor: theme.warning},
                        ]}
                      />
                      <Text
                        style={[
                          styles.statusPillText,
                          {color: theme.warning},
                        ]}>
                        Not started
                      </Text>
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.attendancePercent,
                        {color: status.fg},
                      ]}>
                      {percent !== null ? `${percent}%` : '—'}
                    </Text>
                  )}
                </View>

                <Text
                  style={[
                    styles.attendanceMeta,
                    {color: theme.textSecondary},
                  ]}>
                  {classesNotStarted
                    ? semesterNotStarted
                      ? `Classes start ${formatDateKeyFriendly(semesterStartDate)}`
                      : 'Classes have not started yet'
                    : totalForCourse > 0
                    ? `${attended} of ${totalForCourse} ${
                        totalForCourse === 1 ? 'class' : 'classes'
                      } attended${
                        lastDate
                          ? ` • Last ${formatDateKeyFriendly(lastDate)}`
                          : ''
                      }`
                    : 'Not scheduled in timetable'}
                </Text>

                {percent !== null ? (
                  <View style={styles.progressWrap}>
                    <ProgressBar percent={percent} color={status.fg} />
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}

      {/* Timetable Slots Editor Modal */}
      <CourseSlotsModal
        course={selectedSlotCourse}
        visible={selectedSlotCourse !== null}
        onClose={() => setSelectedSlotCourse(null)}
        onChanged={loadData}
      />

      {/* Quick Roll Number Editor Modal */}
      <Modal
        visible={rollModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRollModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {backgroundColor: theme.surface, borderColor: theme.border},
            ]}>
            <Text style={[styles.modalTitle, {color: theme.textPrimary}]}>
              Student Roll Number
            </Text>
            <Text style={[styles.modalDesc, {color: theme.textSecondary}]}>
              Displayed in the top-right corner of your Home screen.
            </Text>
            <TextInput
              value={rollDraft}
              onChangeText={setRollDraft}
              placeholder="24MI3FP34"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="characters"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={saveRollNumber}
              style={[
                styles.modalInput,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setRollModalVisible(false)}
                style={[styles.modalCancelBtn, {borderColor: theme.border}]}>
                <Text
                  style={[
                    styles.modalCancelText,
                    {color: theme.textSecondary},
                  ]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={saveRollNumber}
                style={[styles.modalSaveBtn, {backgroundColor: theme.ink}]}>
                <Text
                  style={[
                    styles.modalSaveText,
                    {color: theme.isDark ? '#111111' : '#FFFFFF'},
                  ]}>
                  Save
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.screen,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appTitle: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  rollBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  rollBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  topSection: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 18,
    paddingBottom: 8,
  },
  greetingTitle: {
    fontSize: 26,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  greetingSub: {
    fontSize: 14,
    marginTop: 4,
  },
  segmentWrap: {
    marginTop: 16,
  },
  hubContainer: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 20,
  },
  folderWrapper: {
    width: '100%',
  },
  folderTab: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderWidth: 1,
    borderBottomWidth: 0,
    marginLeft: 12,
  },
  folderTabDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  folderTabLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  folderBox: {
    borderRadius: RADIUS.card,
    borderTopLeftRadius: 10,
    borderWidth: 1,
    padding: 20,
  },
  folderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  folderIconBox: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderTitle: {
    fontSize: 19,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  folderDesc: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 19,
  },
  folderDivider: {
    height: 1,
    marginVertical: 14,
  },
  folderMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  folderMetaPrimary: {
    fontSize: 13,
    fontWeight: '600',
  },
  folderMetaDot: {
    fontSize: 12,
  },
  folderMetaSub: {
    fontSize: 13,
  },
  attendanceList: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 12,
    paddingBottom: 32,
  },
  attendanceCard: {
    borderWidth: 1,
    borderRadius: RADIUS.card,
    padding: 16,
    marginBottom: 10,
  },
  attendanceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  attendanceTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  courseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  attendanceCourseName: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  attendancePercent: {
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  attendanceMeta: {
    fontSize: 13,
    marginTop: 6,
  },
  progressWrap: {
    marginTop: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  modalDesc: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '500',
  },
  modalSaveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
