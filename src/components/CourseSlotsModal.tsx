import React, {useCallback, useEffect, useState} from 'react';
import {
  Alert,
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
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  addTimetableSlot,
  deleteTimetableSlot,
  getAllTimetableSlots,
  updateTimetableSlot,
} from '../db/database';
import {CourseWithStats, TimetableSlot} from '../types/models';
import {
  getDayNameShort,
  minutesTo12Hour,
  minutesTo24Hour,
  parseTimeToMinutes,
} from '../utils/dateWeekUtils';

const DAYS = [0, 1, 2, 3, 4, 5, 6];

interface Props {
  course: CourseWithStats | null;
  visible: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export const CourseSlotsModal: React.FC<Props> = ({
  course,
  visible,
  onClose,
  onChanged,
}) => {
  const theme = useAppTheme();
  const [slots, setSlots] = useState<TimetableSlot[]>([]);
  const [editingSlotId, setEditingSlotId] = useState<number | null>(null);
  const [dayOfWeek, setDayOfWeek] = useState(0);
  const [startText, setStartText] = useState('09:00');
  const [endText, setEndText] = useState('09:55');
  const [room, setRoom] = useState('');
  const [clashWarning, setClashWarning] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setEditingSlotId(null);
    setDayOfWeek(0);
    setStartText('09:00');
    setEndText('09:55');
    setRoom('');
    setClashWarning(null);
  }, []);

  const loadSlots = useCallback(async () => {
    if (!course) {
      return;
    }
    const all = await getAllTimetableSlots();
    setSlots(all.filter(s => s.courseId === course.id));
  }, [course]);

  useEffect(() => {
    if (visible && course) {
      resetForm();
      loadSlots();
    }
  }, [visible, course, loadSlots, resetForm]);

  if (!course) {
    return null;
  }

  const startEdit = (slot: TimetableSlot) => {
    setEditingSlotId(slot.id);
    setDayOfWeek(slot.dayOfWeek);
    setStartText(minutesTo24Hour(slot.startMinutes));
    setEndText(minutesTo24Hour(slot.endMinutes));
    setRoom(slot.room);
    setClashWarning(null);
  };

  const handleDeleteSlot = (slot: TimetableSlot) => {
    Alert.alert(
      'Delete Slot',
      `Remove ${getDayNameShort(slot.dayOfWeek)} ${minutesTo12Hour(
        slot.startMinutes,
      )} – ${minutesTo12Hour(slot.endMinutes)} from timetable?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteTimetableSlot(slot.id);
            if (editingSlotId === slot.id) {
              resetForm();
            }
            await loadSlots();
            onChanged();
          },
        },
      ],
    );
  };

  const handleSaveSlot = async () => {
    setClashWarning(null);
    const startMinutes = parseTimeToMinutes(startText.trim());
    const endMinutes = parseTimeToMinutes(endText.trim());

    if (
      !Number.isFinite(startMinutes) ||
      !Number.isFinite(endMinutes) ||
      startMinutes < 0 ||
      endMinutes <= startMinutes ||
      endMinutes > 24 * 60
    ) {
      Alert.alert(
        'Invalid Time',
        'Enter valid start and end times (e.g. 09:00 and 09:55, or 2:00 PM and 2:55 PM). End time must be after start time.',
      );
      return;
    }

    const result =
      editingSlotId !== null
        ? await updateTimetableSlot({
            slotId: editingSlotId,
            dayOfWeek,
            startMinutes,
            endMinutes,
            room,
          })
        : await addTimetableSlot({
            courseId: course.id,
            dayOfWeek,
            startMinutes,
            endMinutes,
            room,
          });

    if (!result.ok) {
      const c = result.clash;
      const msg = `Slot clashes with ${c.courseName} (${getDayNameShort(
        c.dayOfWeek,
      )}, ${minutesTo12Hour(c.startMinutes)} – ${minutesTo12Hour(
        c.endMinutes,
      )}). Slot was not saved.`;
      setClashWarning(msg);
      Alert.alert('Slot Clash', msg);
      return;
    }

    resetForm();
    await loadSlots();
    onChanged();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {backgroundColor: theme.surface, borderColor: theme.border},
          ]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <View
                style={[styles.courseDot, {backgroundColor: course.color}]}
              />
              <View style={styles.headerTextWrap}>
                <Text
                  style={[styles.title, {color: theme.textPrimary}]}
                  numberOfLines={1}>
                  {course.name}
                </Text>
                <Text style={[styles.subtitle, {color: theme.textSecondary}]}>
                  Timetable Slots
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Icon name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}>
            {/* Existing slots */}
            <Text style={[styles.sectionLabel, {color: theme.textSecondary}]}>
              Scheduled Slots ({slots.length})
            </Text>
            {slots.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  {
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                  },
                ]}>
                <Text style={[styles.emptyText, {color: theme.textSecondary}]}>
                  No slots scheduled yet. Add one below.
                </Text>
              </View>
            ) : (
              slots.map(slot => {
                const isEditing = editingSlotId === slot.id;
                return (
                  <View
                    key={slot.id}
                    style={[
                      styles.slotRow,
                      {
                        backgroundColor: isEditing
                          ? theme.primarySoft
                          : theme.surfaceMuted,
                        borderColor: isEditing ? theme.primary : theme.border,
                      },
                    ]}>
                    <View style={styles.slotInfo}>
                      <Text
                        style={[styles.slotDay, {color: theme.textPrimary}]}>
                        {getDayNameShort(slot.dayOfWeek)} •{' '}
                        {minutesTo12Hour(slot.startMinutes)} –{' '}
                        {minutesTo12Hour(slot.endMinutes)}
                      </Text>
                      {slot.room ? (
                        <Text
                          style={[
                            styles.slotRoom,
                            {color: theme.textSecondary},
                          ]}>
                          Room {slot.room}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.slotActions}>
                      <Pressable
                        onPress={() => startEdit(slot)}
                        hitSlop={8}
                        style={styles.iconBtn}>
                        <Icon
                          name="pencil-outline"
                          size={18}
                          color={theme.textPrimary}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => handleDeleteSlot(slot)}
                        hitSlop={8}
                        style={styles.iconBtn}>
                        <Icon
                          name="trash-can-outline"
                          size={18}
                          color={theme.danger}
                        />
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}

            {/* Add / Edit Form */}
            <View
              style={[
                styles.formCard,
                {backgroundColor: theme.surfaceMuted, borderColor: theme.border},
              ]}>
              <Text style={[styles.formTitle, {color: theme.textPrimary}]}>
                {editingSlotId !== null ? 'Edit Slot' : 'Add Slot'}
              </Text>

              <Text style={[styles.fieldLabel, {color: theme.textSecondary}]}>
                Day
              </Text>
              <View style={styles.dayRow}>
                {DAYS.map(d => {
                  const selected = d === dayOfWeek;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => {
                        setDayOfWeek(d);
                        setClashWarning(null);
                      }}
                      style={[
                        styles.dayChip,
                        {
                          backgroundColor: selected
                            ? theme.ink
                            : theme.surface,
                          borderColor: selected ? theme.ink : theme.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dayChipText,
                          {
                            color: selected
                              ? theme.isDark
                                ? '#111111'
                                : '#FFFFFF'
                              : theme.textPrimary,
                          },
                        ]}>
                        {getDayNameShort(d)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.timeRow}>
                <View style={styles.timeCol}>
                  <Text
                    style={[styles.fieldLabel, {color: theme.textSecondary}]}>
                    Start Time
                  </Text>
                  <TextInput
                    value={startText}
                    onChangeText={t => {
                      setStartText(t);
                      setClashWarning(null);
                    }}
                    placeholder="09:00"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        color: theme.textPrimary,
                      },
                    ]}
                  />
                </View>
                <View style={styles.timeCol}>
                  <Text
                    style={[styles.fieldLabel, {color: theme.textSecondary}]}>
                    End Time
                  </Text>
                  <TextInput
                    value={endText}
                    onChangeText={t => {
                      setEndText(t);
                      setClashWarning(null);
                    }}
                    placeholder="09:55"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        color: theme.textPrimary,
                      },
                    ]}
                  />
                </View>
              </View>

              <Text style={[styles.fieldLabel, {color: theme.textSecondary}]}>
                Room (optional)
              </Text>
              <TextInput
                value={room}
                onChangeText={setRoom}
                placeholder="e.g. NR311"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />

              {clashWarning ? (
                <View
                  style={[
                    styles.clashBanner,
                    {
                      backgroundColor: theme.dangerSoft,
                      borderColor: theme.danger,
                    },
                  ]}>
                  <Icon
                    name="alert-circle-outline"
                    size={16}
                    color={theme.danger}
                  />
                  <Text style={[styles.clashText, {color: theme.danger}]}>
                    {clashWarning}
                  </Text>
                </View>
              ) : null}

              <View style={styles.formActions}>
                {editingSlotId !== null && (
                  <Pressable
                    onPress={resetForm}
                    style={[
                      styles.cancelBtn,
                      {
                        borderColor: theme.border,
                        backgroundColor: theme.surface,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.cancelBtnText,
                        {color: theme.textSecondary},
                      ]}>
                      Cancel
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={handleSaveSlot}
                  style={({pressed}) => [
                    styles.saveBtn,
                    {
                      backgroundColor: theme.ink,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.saveBtnText,
                      {color: theme.isDark ? '#111111' : '#FFFFFF'},
                    ]}>
                    {editingSlotId !== null ? 'Update Slot' : 'Add Slot'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    maxHeight: '85%',
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    paddingRight: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  courseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  scrollBody: {
    paddingBottom: 12,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptyBox: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 12,
    marginBottom: 14,
  },
  emptyText: {
    fontSize: 13,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  slotInfo: {
    flex: 1,
    paddingRight: 8,
  },
  slotDay: {
    fontSize: 14,
    fontWeight: '600',
  },
  slotRoom: {
    fontSize: 12,
    marginTop: 2,
  },
  slotActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    padding: 6,
  },
  formCard: {
    borderWidth: 1,
    borderRadius: RADIUS.card,
    padding: 14,
    marginTop: 8,
  },
  formTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  dayChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  timeCol: {
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    marginBottom: 10,
  },
  clashBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    padding: 10,
    marginBottom: 10,
  },
  clashText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '500',
  },
  saveBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: RADIUS.sm,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
