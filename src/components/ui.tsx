import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';

// ---------- SegmentedControl ----------

export interface SegmentOption<T extends string> {
  key: T;
  label: string;
  icon?: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const theme = useAppTheme();

  return (
    <View
      style={[
        styles.segmentTrack,
        {
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.border,
        },
      ]}>
      {options.map(opt => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            style={({pressed}) => [
              styles.segmentItem,
              active && {
                backgroundColor: theme.ink,
              },
              pressed && !active && {opacity: 0.7},
            ]}>
            {opt.icon ? (
              <Icon
                name={opt.icon}
                size={16}
                color={
                  active
                    ? theme.isDark
                      ? '#111111'
                      : '#FFFFFF'
                    : theme.textSecondary
                }
              />
            ) : null}
            <Text
              style={[
                styles.segmentLabel,
                {
                  color: active
                    ? theme.isDark
                      ? '#111111'
                      : '#FFFFFF'
                    : theme.textSecondary,
                },
              ]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- SectionHeader ----------

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionIcon?: string;
  onActionPress?: () => void;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  actionLabel,
  actionIcon,
  onActionPress,
}) => {
  const theme = useAppTheme();
  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionHeaderLeft}>
        <Text style={[styles.sectionTitle, {color: theme.textPrimary}]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sectionSubtitle, {color: theme.textSecondary}]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          style={({pressed}) => [
            styles.sectionActionBtn,
            {
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}>
          {actionIcon ? (
            <Icon name={actionIcon} size={15} color={theme.textPrimary} />
          ) : null}
          <Text style={[styles.sectionActionText, {color: theme.textPrimary}]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

// ---------- ProgressBar ----------

interface ProgressBarProps {
  percent: number;
  color: string;
  height?: number;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  percent,
  color,
  height = 5,
}) => {
  const theme = useAppTheme();
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View
      style={[
        styles.progressTrack,
        {
          height,
          borderRadius: height / 2,
          backgroundColor: theme.surfaceMuted,
        },
      ]}>
      <View
        style={[
          styles.progressFill,
          {
            width: `${clamped}%`,
            backgroundColor: color,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
};

// ---------- EmptyState ----------

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onActionPress?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onActionPress,
}) => {
  const theme = useAppTheme();
  return (
    <View style={styles.emptyWrap}>
      <View
        style={[
          styles.emptyIconCircle,
          {backgroundColor: theme.surfaceMuted, borderColor: theme.border},
        ]}>
        <Icon name={icon} size={28} color={theme.textSecondary} />
      </View>
      <Text style={[styles.emptyTitle, {color: theme.textPrimary}]}>
        {title}
      </Text>
      <Text style={[styles.emptyDesc, {color: theme.textSecondary}]}>
        {description}
      </Text>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          style={({pressed}) => [
            styles.emptyCta,
            {backgroundColor: theme.ink, opacity: pressed ? 0.85 : 1},
          ]}>
          <Text
            style={[
              styles.emptyCtaText,
              {color: theme.isDark ? '#111111' : '#FFFFFF'},
            ]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

// ---------- CaptureActionBar ----------

interface CaptureActionBarProps {
  onTakePhoto: () => void;
  onPickGallery: () => void;
  onImportPdf: () => void;
}

export const CaptureActionBar: React.FC<CaptureActionBarProps> = ({
  onTakePhoto,
  onPickGallery,
  onImportPdf,
}) => {
  const theme = useAppTheme();
  const items = [
    {
      label: 'Take Photo',
      icon: 'camera-outline',
      color: theme.textPrimary,
      onPress: onTakePhoto,
    },
    {
      label: 'Gallery',
      icon: 'image-multiple-outline',
      color: theme.textPrimary,
      onPress: onPickGallery,
    },
    {
      label: 'Import PDF',
      icon: 'file-document-outline',
      color: theme.textPrimary,
      onPress: onImportPdf,
    },
  ];

  return (
    <View style={styles.captureRow}>
      {items.map(item => (
        <Pressable
          key={item.label}
          onPress={item.onPress}
          style={({pressed}) => [
            styles.captureBtn,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}>
          <Icon name={item.icon} size={18} color={item.color} />
          <Text style={[styles.captureLabel, {color: theme.textPrimary}]}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
};

// ---------- SavedPdfCard ----------

interface SavedPdfCardProps {
  title: string;
  meta: string;
  onOpen: () => void;
  onShare: () => void;
  onDelete: () => void;
}

export const SavedPdfCard: React.FC<SavedPdfCardProps> = ({
  title,
  meta,
  onOpen,
  onShare,
  onDelete,
}) => {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onOpen}
      style={({pressed}) => [
        styles.pdfCard,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}>
      <View
        style={[styles.pdfIconBox, {backgroundColor: theme.surfaceMuted}]}>
        <Icon name="file-pdf-box" size={22} color={theme.danger} />
      </View>
      <View style={styles.pdfInfo}>
        <Text
          style={[styles.pdfTitle, {color: theme.textPrimary}]}
          numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.pdfMeta, {color: theme.textSecondary}]}>
          {meta}
        </Text>
      </View>
      <Pressable onPress={onShare} hitSlop={8} style={styles.pdfIconAction}>
        <Icon name="share-variant-outline" size={18} color={theme.textSecondary} />
      </Pressable>
      <Pressable onPress={onDelete} hitSlop={8} style={styles.pdfIconAction}>
        <Icon name="trash-can-outline" size={18} color={theme.textMuted} />
      </Pressable>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  segmentTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADIUS.button,
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    gap: 6,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flex: 1,
    paddingRight: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  sectionActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  sectionActionText: {
    fontSize: 13,
    fontWeight: '500',
  },
  progressTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 56,
    paddingHorizontal: 28,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 6,
  },
  emptyCta: {
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: RADIUS.button,
  },
  emptyCtaText: {
    fontSize: 14,
    fontWeight: '600',
  },
  captureRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  captureBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    gap: 6,
  },
  captureLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  pdfCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginBottom: 10,
  },
  pdfIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pdfInfo: {
    flex: 1,
    marginRight: 8,
  },
  pdfTitle: {
    fontSize: 14,
    fontWeight: '500',
  },
  pdfMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  pdfIconAction: {
    padding: 6,
  },
});
