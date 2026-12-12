import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {CourseWithStats} from '../types/models';

interface Props {
  course: CourseWithStats;
  onPress: () => void;
  onLongPress?: () => void;
  onDelete?: () => void;
}

export const CourseFolderCard: React.FC<Props> = ({
  course,
  onPress,
  onLongPress,
  onDelete,
}) => {
  const theme = useAppTheme();

  const totalFiles = course.photoCount + course.pdfCount;
  const parts: string[] = [];
  if (course.photoCount > 0) {
    parts.push(
      `${course.photoCount} ${course.photoCount === 1 ? 'photo' : 'photos'}`,
    );
  }
  if (course.pdfCount > 0) {
    parts.push(`${course.pdfCount} ${course.pdfCount === 1 ? 'PDF' : 'PDFs'}`);
  }
  const summary = parts.length > 0 ? parts.join(' • ') : 'No files yet';

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({pressed}) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: pressed ? 0.78 : 1,
        },
      ]}>
      <View style={styles.topRow}>
        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: theme.isDark
                ? `${course.color}24`
                : `${course.color}16`,
            },
          ]}>
          <Icon name="folder-outline" size={20} color={course.color} />
        </View>
        {onDelete ? (
          <Pressable
            onPress={onDelete}
            hitSlop={10}
            style={({pressed}) => ({opacity: pressed ? 0.5 : 1, padding: 2})}>
            <Icon name="trash-can-outline" size={18} color={theme.textMuted} />
          </Pressable>
        ) : (
          <Icon name="chevron-right" size={18} color={theme.textMuted} />
        )}
      </View>

      <View style={styles.body}>
        <Text
          style={[styles.name, {color: theme.textPrimary}]}
          numberOfLines={1}>
          {course.name}
        </Text>
        <Text
          style={[styles.meta, {color: theme.textSecondary}]}
          numberOfLines={1}>
          {summary}
        </Text>
      </View>

      <View style={styles.footerRow}>
        {course.weekCount > 0 || totalFiles > 0 ? (
          <>
            <View style={[styles.accentDot, {backgroundColor: course.color}]} />
            <Text style={[styles.footerText, {color: theme.textMuted}]}>
              {course.weekCount > 0
                ? `${course.weekCount} ${
                    course.weekCount === 1 ? 'week' : 'weeks'
                  }`
                : `${totalFiles} ${totalFiles === 1 ? 'file' : 'files'}`}
            </Text>
          </>
        ) : (
          <Text style={[styles.footerText, {color: theme.textMuted}]}>
            Empty
          </Text>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flex: 1,
    flexBasis: 0,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 15,
    height: 142,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    marginTop: 12,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  meta: {
    fontSize: 12,
    marginTop: 3,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    height: 16,
  },
  accentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  footerText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
