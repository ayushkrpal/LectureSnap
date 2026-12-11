import React, {useState} from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppTheme} from '../context/ThemeContext';
import {saveExtractedTimetable} from '../db/database';
import {ExtractedSlot} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {DAY_NAMES_SHORT} from '../utils/dateWeekUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'ReviewTimetable'>;

export const ReviewTimetableScreen: React.FC<Props> = ({
  route,
  navigation,
}) => {
  const theme = useAppTheme();
  const [slots, setSlots] = useState<ExtractedSlot[]>(
    route.params.extractedSlots,
  );
  const [saving, setSaving] = useState(false);

  const updateSlot = (id: string, patch: Partial<ExtractedSlot>) => {
    setSlots(prev => prev.map(s => (s.id === id ? {...s, ...patch} : s)));
  };

  const removeSlot = (id: string) => {
    setSlots(prev => prev.filter(s => s.id !== id));
  };

  const addEmptySlot = () => {
    setSlots(prev => [
      ...prev,
      {
        id: `manual_${Date.now()}`,
        courseName: '',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '10:00',
        room: '',
      },
    ]);
  };

  const handleConfirm = async () => {
    const valid = slots.filter(s => s.courseName.trim().length > 0);
    if (valid.length === 0) {
      Alert.alert(
        'Add at Least One Class',
        'Please include at least one class with a course name before saving.',
      );
      return;
    }

    setSaving(true);
    try {
      await saveExtractedTimetable(valid);
      navigation.reset({
        index: 0,
        routes: [{name: 'MainTabs'}],
      });
    } catch (err: any) {
      Alert.alert(
        'Could Not Save Timetable',
        err?.message || 'An unexpected error occurred.',
      );
    } finally {
      setSaving(false);
    }
  };

  const uniqueCourseCount = new Set(
    slots
      .map(s => s.courseName.trim().toLowerCase())
      .filter(name => name.length > 0),
  ).size;

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.heading, {color: theme.textPrimary}]}>
          Review Weekly Timetable
        </Text>
        <Text style={[styles.subtitle, {color: theme.textSecondary}]}>
          {slots.length} {slots.length === 1 ? 'class slot' : 'class slots'} •{' '}
          {uniqueCourseCount}{' '}
          {uniqueCourseCount === 1 ? 'course folder' : 'course folders'} will be
          created automatically.
        </Text>

        {slots.map(slot => (
          <View
            key={slot.id}
            style={[
              styles.slotCard,
              {backgroundColor: theme.surface, borderColor: theme.border},
            ]}>
            <View style={styles.slotHeader}>
              <TextInput
                value={slot.courseName}
                onChangeText={val => updateSlot(slot.id, {courseName: val})}
                placeholder="Course name (e.g., Operating Systems)"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.courseInput,
                  {
                    color: theme.textPrimary,
                    borderColor: theme.border,
                    backgroundColor: theme.background,
                  },
                ]}
              />
              <Pressable
                onPress={() => removeSlot(slot.id)}
                hitSlop={8}
                style={styles.removeBtn}>
                <Icon name="trash-can-outline" size={20} color={theme.danger} />
              </Pressable>
            </View>

            <View style={styles.dayRow}>
              {DAY_NAMES_SHORT.map((label, idx) => {
                const dayNum = idx + 1;
                const active = slot.dayOfWeek === dayNum;
                return (
                  <Pressable
                    key={label}
                    onPress={() => updateSlot(slot.id, {dayOfWeek: dayNum})}
                    style={[
                      styles.dayChip,
                      {
                        backgroundColor: active
                          ? theme.primary
                          : theme.surfaceMuted,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.dayChipText,
                        {
                          color: active
                            ? theme.primaryText
                            : theme.textSecondary,
                        },
                      ]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.timeRow}>
              <View style={styles.timeField}>
                <Text style={[styles.fieldLabel, {color: theme.textMuted}]}>
                  Start Time (24-hour)
                </Text>
                <TextInput
                  value={slot.startTime}
                  onChangeText={val => updateSlot(slot.id, {startTime: val})}
                  placeholder="09:00"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.smallInput,
                    {
                      color: theme.textPrimary,
                      borderColor: theme.border,
                      backgroundColor: theme.background,
                    },
                  ]}
                />
              </View>

              <View style={styles.timeField}>
                <Text style={[styles.fieldLabel, {color: theme.textMuted}]}>
                  End Time (24-hour)
                </Text>
                <TextInput
                  value={slot.endTime}
                  onChangeText={val => updateSlot(slot.id, {endTime: val})}
                  placeholder="10:00"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.smallInput,
                    {
                      color: theme.textPrimary,
                      borderColor: theme.border,
                      backgroundColor: theme.background,
                    },
                  ]}
                />
              </View>

              <View style={styles.timeField}>
                <Text style={[styles.fieldLabel, {color: theme.textMuted}]}>
                  Room
                </Text>
                <TextInput
                  value={slot.room}
                  onChangeText={val => updateSlot(slot.id, {room: val})}
                  placeholder="Optional"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.smallInput,
                    {
                      color: theme.textPrimary,
                      borderColor: theme.border,
                      backgroundColor: theme.background,
                    },
                  ]}
                />
              </View>
            </View>
          </View>
        ))}

        <Pressable
          onPress={addEmptySlot}
          style={[
            styles.addSlotBtn,
            {borderColor: theme.primary, backgroundColor: theme.primarySoft},
          ]}>
          <Icon name="plus" size={18} color={theme.primary} />
          <Text style={[styles.addSlotText, {color: theme.primary}]}>
            Add Class Slot
          </Text>
        </Pressable>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {backgroundColor: theme.surface, borderTopColor: theme.border},
        ]}>
        <Pressable
          onPress={handleConfirm}
          disabled={saving}
          style={[
            styles.confirmBtn,
            {backgroundColor: theme.primary, opacity: saving ? 0.6 : 1},
          ]}>
          <Text style={[styles.confirmText, {color: theme.primaryText}]}>
            {saving
              ? 'Creating Course Folders...'
              : 'Confirm Timetable & Create Folders'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 24,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
  },
  slotCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  courseInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    fontWeight: '600',
  },
  removeBtn: {
    padding: 6,
  },
  dayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 10,
  },
  dayChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  dayChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  timeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  timeField: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    marginBottom: 4,
  },
  smallInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
  },
  addSlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    gap: 6,
    marginTop: 4,
  },
  addSlotText: {
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
  },
  confirmBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  confirmText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
