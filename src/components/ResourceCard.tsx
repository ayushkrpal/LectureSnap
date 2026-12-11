import React from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {CourseResource} from '../types/models';
import {
  formatFileSize,
  formatTimeFromTimestamp,
} from '../utils/dateWeekUtils';

interface Props {
  resource: CourseResource;
  onPress: () => void;
  onDelete: () => void;
}

export const ResourceCard: React.FC<Props> = ({
  resource,
  onPress,
  onDelete,
}) => {
  const theme = useAppTheme();
  const isPdf = resource.resourceType === 'pdf';
  const isSummary = resource.title.startsWith('Daily Summary');
  const imgUri = resource.filePath.startsWith('file://')
    ? resource.filePath
    : `file://${resource.filePath}`;

  return (
    <Pressable
      onPress={onPress}
      style={({pressed}) => [
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: pressed ? 0.78 : 1,
        },
      ]}>
      {isPdf ? (
        <View
          style={[
            styles.pdfThumb,
            {
              backgroundColor: isSummary
                ? theme.purpleSoft
                : theme.surfaceMuted,
            },
          ]}>
          <Icon
            name={isSummary ? 'auto-fix' : 'file-pdf-box'}
            size={24}
            color={isSummary ? theme.purple : theme.danger}
          />
        </View>
      ) : (
        <Image source={{uri: imgUri}} style={styles.photoThumb} />
      )}

      <View style={styles.info}>
        <Text
          style={[styles.title, {color: theme.textPrimary}]}
          numberOfLines={1}>
          {resource.title}
        </Text>
        <Text style={[styles.meta, {color: theme.textSecondary}]}>
          {isSummary ? 'AI Summary PDF' : isPdf ? 'PDF Document' : 'Photo'} •{' '}
          {formatTimeFromTimestamp(resource.createdAt)} •{' '}
          {formatFileSize(resource.fileSize)}
        </Text>
        {resource.caption ? (
          <Text
            style={[styles.caption, {color: theme.textMuted}]}
            numberOfLines={1}>
            {resource.caption}
          </Text>
        ) : null}
      </View>

      <Pressable onPress={onDelete} hitSlop={10} style={styles.deleteBtn}>
        <Icon name="trash-can-outline" size={18} color={theme.textMuted} />
      </Pressable>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginBottom: 10,
  },
  photoThumb: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: '#F0F0F0',
  },
  pdfThumb: {
    width: 54,
    height: 54,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '500',
  },
  meta: {
    fontSize: 12,
    marginTop: 3,
  },
  caption: {
    fontSize: 12,
    marginTop: 3,
  },
  deleteBtn: {
    padding: 6,
  },
});
