import React, {useCallback, useState} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {EmptyState} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  getAttendedSlotIdsForDate,
  getSetting,
  getTimetableSlotsWithCourse,
  setAttendanceForSlots,
} from '../db/database';
import {TimetableSlotWithCourse} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {
  DAY_NAMES_SHORT,
  formatDateKeyFriendly,
  getDayNameFull,
  getIsoDayOfWeek,
  getMondayOfWeek,
  groupConsecutiveSlots,
  minutesTo12Hour,
  toDateKey,
} from '../utils/dateWeekUtils';

function getDateForWeekday(dayOfWeek: number): Date {
  const monday = getMondayOfWeek(new Date());
  const target = new Date(monday);
  target.setDate(monday.getDate() + (dayOfWeek - 1));
  return target;
}

export const TimetableScreen: React.FC = () => {
  const theme = useAppTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [selectedDay, setSelectedDay] = useState<number>(getIsoDayOfWeek());
  const [slots, setSlots] = useState<TimetableSlotWithCourse[]>([]);
  const [attendedSlotIds, setAttendedSlotIds] = useState<number[]>([]);
  const [rollNumber, setRollNumber] = useState<string>('24MI3FP34');

  const selectedDate = getDateForWeekday(selectedDay);
  const selectedDateKey = toDateKey(selectedDate);
  const todayIso = getIsoDayOfWeek();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const loadData = useCallback(async (dateKey: string) => {
    const [slotData, attendedIds, savedRoll] = await Promise.all([
      getTimetableSlotsWithCourse(),
      getAttendedSlotIdsForDate(dateKey),
      getSetting('roll_number'),
    ]);
    setSlots(slotData);
    setAttendedSlotIds(attendedIds);
    setRollNumber(savedRoll?.trim() || '24MI3FP34');
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(selectedDateKey);
    }, [loadData, selectedDateKey]),
  );

  const handleToggleAttendance = async (slot: TimetableSlotWithCourse) => {
    const sessions = groupConsecutiveSlots(
      slots.filter(
        s => s.courseId === slot.courseId && s.dayOfWeek === slot.dayOfWeek,
      ),
    );
    const matchingSession = sessions.find(s => s.slotIds.includes(slot.id));
    const targetIds = matchingSession ? matchingSession.slotIds : [slot.id];
    const isCurrentlyPresent = attendedSlotIds.includes(slot.id);
    const nextPresent = !isCurrentlyPresent;

    await setAttendanceForSlots(
      targetIds,
      slot.courseId,
      selectedDateKey,
      nextPresent,
    );
    setAttendedSlotIds(prev =>
      nextPresent
        ? Array.from(new Set([...prev, ...targetIds]))
        : prev.filter(id => !targetIds.includes(id)),
    );
  };

  const daySlots = slots.filter(s => s.dayOfWeek === selectedDay);

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.title, {color: theme.textPrimary}]}>
            Timetable
          </Text>
          <Text style={[styles.subtitle, {color: theme.textSecondary}]}>
            Your weekly academic schedule.
          </Text>
        </View>
        <View
          style={[
            styles.rollBadge,
            {
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
            },
          ]}>
          <Text style={[styles.rollBadgeText, {color: theme.textPrimary}]}>
            {rollNumber}
          </Text>
        </View>
      </View>

      {/* 7-Day Selector */}
      <View
        style={[
          styles.dayStrip,
          {borderBottomColor: theme.border},
        ]}>
        {DAY_NAMES_SHORT.map((label, idx) => {
          const dayNum = idx + 1;
          const dateNum = getDateForWeekday(dayNum).getDate();
          const isSelected = selectedDay === dayNum;
          const isToday = todayIso === dayNum;
          return (
            <Pressable
              key={label}
              onPress={() => setSelectedDay(dayNum)}
              style={({pressed}) => [
                styles.dayTab,
                {
                  backgroundColor: isSelected ? theme.ink : 'transparent',
                  borderColor: isSelected
                    ? theme.ink
                    : isToday
                    ? theme.border
                    : 'transparent',
                  opacity: pressed && !isSelected ? 0.7 : 1,
                },
              ]}>
              <Text
                style={[
                  styles.dayLabel,
                  {
                    color: isSelected
                      ? theme.isDark
                        ? '#111111'
                        : '#FFFFFF'
                      : theme.textMuted,
                  },
                ]}>
                {label}
              </Text>
              <Text
                style={[
                  styles.dayNumber,
                  {
                    color: isSelected
                      ? theme.isDark
                        ? '#111111'
                        : '#FFFFFF'
                      : theme.textPrimary,
                  },
                ]}>
                {dateNum}
              </Text>
              {isToday ? (
                <View
                  style={[
                    styles.todayDot,
                    {
                      backgroundColor: isSelected
                        ? theme.isDark
                          ? '#111111'
                          : '#FFFFFF'
                        : theme.primary,
                    },
                  ]}
                />
              ) : (
                <View style={styles.todayDotPlaceholder} />
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Selected Date Subheader */}
      <View style={styles.dateBar}>
        <Text style={[styles.dateBarText, {color: theme.textSecondary}]}>
          {formatDateKeyFriendly(selectedDateKey)}
        </Text>
        <Text style={[styles.dateBarCount, {color: theme.textMuted}]}>
          {daySlots.length} {daySlots.length === 1 ? 'class' : 'classes'}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}>
        {daySlots.length === 0 ? (
          <EmptyState
            icon="calendar-blank-outline"
            title={`No classes on ${getDayNameFull(selectedDay)}.`}
            description="Enjoy your free day, or upload your routine to populate your weekly schedule."
          />
        ) : (
          daySlots.map((slot, index) => {
            const isAttended = attendedSlotIds.includes(slot.id);
            const isToday = selectedDay === todayIso;
            const isOngoing =
              isToday &&
              nowMinutes >= slot.startMinutes &&
              nowMinutes <= slot.endMinutes;
            const isCompleted =
              selectedDay < todayIso ||
              (isToday && nowMinutes > slot.endMinutes);
            const isLast = index === daySlots.length - 1;

            return (
              <View key={slot.id} style={styles.timelineRow}>
                {/* Vertical Timeline Column */}
                <View style={styles.timelineCol}>
                  <View
                    style={[
                      styles.timelineNode,
                      {
                        backgroundColor: isOngoing
                          ? theme.primary
                          : isCompleted
                          ? theme.textMuted
                          : theme.ink,
                      },
                    ]}
                  />
                  {!isLast && (
                    <View
                      style={[
                        styles.timelineLine,
                        {backgroundColor: theme.border},
                      ]}
                    />
                  )}
                </View>

                {/* Class Card */}
                <View
                  style={[
                    styles.slotCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: isOngoing ? theme.primary : theme.border,
                      opacity: isCompleted && !isOngoing ? 0.8 : 1,
                    },
                  ]}>
                  <Pressable
                    onPress={() =>
                      navigation.navigate('CourseDetail', {
                        courseId: slot.courseId,
                        courseName: slot.courseName,
                        courseColor: slot.courseColor,
                      })
                    }
                    style={({pressed}) => [
                      styles.slotBody,
                      {opacity: pressed ? 0.72 : 1},
                    ]}>
                    <View style={styles.timeRow}>
                      <Text
                        style={[
                          styles.slotTime,
                          {
                            color: isOngoing
                              ? theme.primary
                              : theme.textSecondary,
                          },
                        ]}>
                        {minutesTo12Hour(slot.startMinutes)} –{' '}
                        {minutesTo12Hour(slot.endMinutes)}
                      </Text>
                      {isOngoing && (
                        <View
                          style={[
                            styles.inProgressPill,
                            {backgroundColor: theme.primarySoft},
                          ]}>
                          <Text
                            style={[
                              styles.inProgressText,
                              {color: theme.primary},
                            ]}>
                            In progress
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.courseRow}>
                      <View
                        style={[
                          styles.courseDot,
                          {backgroundColor: slot.courseColor},
                        ]}
                      />
                      <Text
                        style={[styles.slotCourse, {color: theme.textPrimary}]}
                        numberOfLines={1}>
                        {slot.courseName}
                      </Text>
                    </View>

                    {slot.room ? (
                      <Text
                        style={[styles.slotRoom, {color: theme.textMuted}]}>
                        Room {slot.room}
                      </Text>
                    ) : null}
                  </Pressable>

                  <Pressable
                    onPress={() => handleToggleAttendance(slot)}
                    hitSlop={10}
                    accessibilityLabel={
                      isAttended
                        ? `Unmark attendance for ${slot.courseName}`
                        : `Mark attendance for ${slot.courseName}`
                    }
                    style={({pressed}) => [
                      styles.tickCircle,
                      {
                        backgroundColor: isAttended
                          ? theme.success
                          : 'transparent',
                        borderColor: isAttended
                          ? theme.success
                          : theme.border,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}>
                    <Icon
                      name="check"
                      size={18}
                      color={isAttended ? '#FFFFFF' : theme.textMuted}
                    />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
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
    paddingTop: 18,
    paddingBottom: 14,
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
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
  dayStrip: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.screen,
    paddingBottom: 12,
    gap: 6,
    borderBottomWidth: 1,
  },
  dayTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    alignItems: 'center',
  },
  dayLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  dayNumber: {
    fontSize: 15,
    fontWeight: '600',
    marginTop: 2,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 4,
  },
  todayDotPlaceholder: {
    width: 4,
    height: 4,
    marginTop: 4,
  },
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.screen,
    paddingTop: 14,
    paddingBottom: 6,
  },
  dateBarText: {
    fontSize: 13,
    fontWeight: '500',
  },
  dateBarCount: {
    fontSize: 12,
  },
  listContent: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 8,
    paddingBottom: 32,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  timelineCol: {
    width: 18,
    alignItems: 'center',
    marginRight: 10,
  },
  timelineNode: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 22,
  },
  timelineLine: {
    width: 1.5,
    flex: 1,
    marginTop: 6,
  },
  slotCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.card,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  slotBody: {
    flex: 1,
    paddingRight: 12,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  slotTime: {
    fontSize: 12,
    fontWeight: '500',
  },
  inProgressPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  inProgressText: {
    fontSize: 11,
    fontWeight: '600',
  },
  courseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  courseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  slotCourse: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  slotRoom: {
    fontSize: 12,
    marginTop: 4,
  },
  tickCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
