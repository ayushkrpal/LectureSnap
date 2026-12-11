import React, {useEffect, useState} from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {getOrInitSemesterStartDate} from '../db/database';
import {Course, RecommendedCourse} from '../types/models';
import {
  computeWeekInfo,
  formatDateKeyFriendly,
  parseDateKey,
  toDateKey,
} from '../utils/dateWeekUtils';

export interface ManualSaveTarget {
  weekNumber: number;
  weekLabel: string;
  dateKey: string;
}

interface Props {
  visible: boolean;
  itemSummary: string;
  recommended: RecommendedCourse[];
  allCourses: Course[];
  saving?: boolean;
  manualMode?: boolean;
  onSelectCourse: (course: Course, manualTarget?: ManualSaveTarget) => void;
  onCreateAndSelectCourse: (
    courseName: string,
    manualTarget?: ManualSaveTarget,
  ) => void;
  onClose: () => void;
}

export const RecommendedFoldersSheet: React.FC<Props> = ({
  visible,
  itemSummary,
  recommended,
  allCourses,
  saving = false,
  manualMode = false,
  onSelectCourse,
  onCreateAndSelectCourse,
  onClose,
}) => {
  const theme = useAppTheme();
  const [newCourseName, setNewCourseName] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [semStart, setSemStart] = useState('');
  const [manualDateKey, setManualDateKey] = useState(toDateKey(new Date()));
  const [manualWeek, setManualWeek] = useState(1);

  useEffect(() => {
    if (!visible || !manualMode) {
      return;
    }
    const today = new Date();
    const todayKey = toDateKey(today);
    setManualDateKey(todayKey);
    getOrInitSemesterStartDate().then(start => {
      setSemStart(start);
      const info = computeWeekInfo(today, start);
      setManualWeek(info.weekNumber);
    });
  }, [visible, manualMode]);

  const applyDateOffset = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    const key = toDateKey(d);
    setManualDateKey(key);
    if (semStart) {
      setManualWeek(computeWeekInfo(d, semStart).weekNumber);
    }
  };

  const handleDateChange = (text: string) => {
    setManualDateKey(text);
    if (/^\d{4}-\d{2}-\d{2}$/.test(text.trim()) && semStart) {
      const parsed = parseDateKey(text.trim());
      setManualWeek(computeWeekInfo(parsed, semStart).weekNumber);
    }
  };

  const buildManualTarget = (): ManualSaveTarget | undefined => {
    if (!manualMode) {
      return undefined;
    }
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(manualDateKey.trim())
      ? manualDateKey.trim()
      : toDateKey(new Date());
    return {
      weekNumber: Math.max(1, manualWeek),
      weekLabel: `Week ${Math.max(1, manualWeek)}`,
      dateKey: cleanDate,
    };
  };

  const recommendedIds = new Set(recommended.map(r => r.course.id));
  const otherCourses = allCourses.filter(c => !recommendedIds.has(c.id));

  const handleCreate = () => {
    const trimmed = newCourseName.trim();
    if (!trimmed) {
      return;
    }
    onCreateAndSelectCourse(trimmed, buildManualTarget());
    setNewCourseName('');
    setShowCreate(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {backgroundColor: theme.surface, borderColor: theme.border},
          ]}>
          <View
            style={[styles.handle, {backgroundColor: theme.border}]}
          />

          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={[styles.title, {color: theme.textPrimary}]}>
                {manualMode ? 'Choose Folder, Week & Day' : 'Save to Course Folder'}
              </Text>
              <Text style={[styles.subtitle, {color: theme.textSecondary}]}>
                {itemSummary}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              disabled={saving}
              style={[styles.closeBtn, {backgroundColor: theme.surfaceMuted}]}
              hitSlop={10}>
              <Icon name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
            {manualMode && (
              <View
                style={[
                  styles.manualBox,
                  {
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                  },
                ]}>
                <View style={styles.manualRow}>
                  <Text
                    style={[styles.manualLabel, {color: theme.textSecondary}]}>
                    Week
                  </Text>
                  <View style={styles.weekStepper}>
                    <Pressable
                      onPress={() => setManualWeek(w => Math.max(1, w - 1))}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}>
                      <Icon name="minus" size={16} color={theme.textPrimary} />
                    </Pressable>
                    <Text
                      style={[styles.weekVal, {color: theme.textPrimary}]}>
                      Week {manualWeek}
                    </Text>
                    <Pressable
                      onPress={() => setManualWeek(w => w + 1)}
                      style={[
                        styles.stepBtn,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}>
                      <Icon name="plus" size={16} color={theme.textPrimary} />
                    </Pressable>
                  </View>
                </View>

                <Text
                  style={[
                    styles.manualLabel,
                    {color: theme.textSecondary, marginTop: 10, marginBottom: 6},
                  ]}>
                  Day ({/^\d{4}-\d{2}-\d{2}$/.test(manualDateKey.trim())
                    ? formatDateKeyFriendly(manualDateKey.trim())
                    : 'YYYY-MM-DD'})
                </Text>
                <View style={styles.quickDaysRow}>
                  {[
                    {label: 'Today', offset: 0},
                    {label: 'Yesterday', offset: 1},
                    {label: '2 days ago', offset: 2},
                    {label: '1 week ago', offset: 7},
                  ].map(chip => (
                    <Pressable
                      key={chip.label}
                      onPress={() => applyDateOffset(chip.offset)}
                      style={[
                        styles.dayChip,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dayChipText,
                          {color: theme.textPrimary},
                        ]}>
                        {chip.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={manualDateKey}
                  onChangeText={handleDateChange}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                      marginTop: 8,
                    },
                  ]}
                />
              </View>
            )}

            {!manualMode && recommended.length > 0 && (
              <>
                <Text
                  style={[styles.sectionLabel, {color: theme.textMuted}]}>
                  Suggested by Schedule
                </Text>
                {recommended.map(item => (
                  <Pressable
                    key={item.course.id}
                    disabled={saving}
                    onPress={() =>
                      onSelectCourse(item.course, buildManualTarget())
                    }
                    style={({pressed}) => [
                      styles.folderRow,
                      {
                        backgroundColor: item.isHappeningNow
                          ? theme.primarySoft
                          : theme.surface,
                        borderColor: item.isHappeningNow
                          ? theme.primary
                          : theme.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}>
                    <View
                      style={[
                        styles.colorDot,
                        {backgroundColor: item.course.color},
                      ]}
                    />
                    <View style={styles.folderText}>
                      <Text
                        style={[styles.folderName, {color: theme.textPrimary}]}
                        numberOfLines={1}>
                        {item.course.name}
                      </Text>
                      <Text
                        style={[
                          styles.folderHint,
                          {
                            color: item.isHappeningNow
                              ? theme.primary
                              : theme.textSecondary,
                          },
                        ]}>
                        {item.scheduleHint}
                      </Text>
                    </View>
                    {item.isHappeningNow ? (
                      <View
                        style={[
                          styles.livePill,
                          {backgroundColor: theme.primary},
                        ]}>
                        <Text style={styles.livePillText}>Now</Text>
                      </View>
                    ) : (
                      <Icon
                        name="chevron-right"
                        size={18}
                        color={theme.textMuted}
                      />
                    )}
                  </Pressable>
                ))}
              </>
            )}

            {(manualMode ? allCourses : otherCourses).length > 0 && (
              <>
                <Text
                  style={[
                    styles.sectionLabel,
                    {color: theme.textMuted, marginTop: manualMode ? 4 : 14},
                  ]}>
                  {manualMode ? 'Choose Course Folder' : 'Other Course Folders'}
                </Text>
                {(manualMode ? allCourses : otherCourses).map(course => (
                  <Pressable
                    key={course.id}
                    disabled={saving}
                    onPress={() => onSelectCourse(course, buildManualTarget())}
                    style={({pressed}) => [
                      styles.folderRow,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}>
                    <View
                      style={[styles.colorDot, {backgroundColor: course.color}]}
                    />
                    <View style={styles.folderText}>
                      <Text
                        style={[styles.folderName, {color: theme.textPrimary}]}
                        numberOfLines={1}>
                        {course.name}
                      </Text>
                    </View>
                    <Icon
                      name="chevron-right"
                      size={18}
                      color={theme.textMuted}
                    />
                  </Pressable>
                ))}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '82%',
    borderTopLeftRadius: RADIUS.sheet,
    borderTopRightRadius: RADIUS.sheet,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 26,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingBottom: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    marginBottom: 8,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 12,
  },
  folderText: {
    flex: 1,
  },
  folderName: {
    fontSize: 15,
    fontWeight: '500',
  },
  folderHint: {
    fontSize: 12,
    marginTop: 2,
  },
  livePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  livePillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  addTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  addTriggerText: {
    fontSize: 14,
    fontWeight: '500',
  },
  createBox: {
    marginTop: 8,
    padding: 14,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    gap: 10,
  },
  createTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  createBtn: {
    borderRadius: RADIUS.sm,
    paddingVertical: 11,
    alignItems: 'center',
  },
  createBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  manualBox: {
    borderWidth: 1,
    borderRadius: RADIUS.button,
    padding: 12,
    marginBottom: 14,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  manualLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  weekStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekVal: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 64,
    textAlign: 'center',
  },
  quickDaysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
