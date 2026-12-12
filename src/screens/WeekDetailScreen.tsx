import React, {useCallback, useLayoutEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {EmptyState, SavedPdfCard, SectionHeader} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  createManualDate,
  deleteDateFolder,
  deleteGeneratedPdf,
  deleteWeekFolder,
  getDatesForWeek,
  getGeneratedPdfsForWeek,
  getResourcesForWeek,
  getSetting,
  SavedGeneratedPdf,
  saveGeneratedPdf,
} from '../db/database';
import {getWeekFolderPath} from '../services/folderStorage';
import {generateMasterPdf, sharePdfFile} from '../services/masterPdfGenerator';
import {DateFolderGroup} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {
  formatDateKeyFriendly,
  formatFileSize,
  toDateKey,
} from '../utils/dateWeekUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'WeekDetail'>;

export const WeekDetailScreen: React.FC<Props> = ({route, navigation}) => {
  const {courseId, courseName, courseColor, weekNumber, weekLabel} =
    route.params;
  const theme = useAppTheme();

  const [dates, setDates] = useState<DateFolderGroup[]>([]);
  const [savedPdfs, setSavedPdfs] = useState<SavedGeneratedPdf[]>([]);
  const [exporting, setExporting] = useState(false);
  const [manualMode, setManualMode] = useState(false);
  const [addDayVisible, setAddDayVisible] = useState(false);
  const [newDateKey, setNewDateKey] = useState(toDateKey(new Date()));

  const loadDates = useCallback(async () => {
    const [data, pdfs, savedAuto] = await Promise.all([
      getDatesForWeek(courseId, weekNumber),
      getGeneratedPdfsForWeek(courseId, weekNumber),
      getSetting('auto_sort_enabled'),
    ]);
    setDates(data);
    setSavedPdfs(pdfs);
    setManualMode(savedAuto === '0');
  }, [courseId, weekNumber]);

  useFocusEffect(
    useCallback(() => {
      loadDates();
    }, [loadDates]),
  );

  const handleRemoveWeek = useCallback(() => {
    Alert.alert(
      'Remove Week Folder',
      `Remove "${weekLabel}" and all saved photos and PDFs inside it? This cannot be undone.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove Folder',
          style: 'destructive',
          onPress: async () => {
            await deleteWeekFolder(courseId, weekNumber);
            navigation.goBack();
          },
        },
      ],
    );
  }, [courseId, navigation, weekLabel, weekNumber]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={handleRemoveWeek}
          hitSlop={8}
          style={({pressed}) => [
            styles.headerRemoveBtn,
            {opacity: pressed ? 0.65 : 1},
          ]}>
          <Icon name="trash-can-outline" size={18} color={theme.danger} />
          <Text style={[styles.headerRemoveText, {color: theme.danger}]}>
            Remove
          </Text>
        </Pressable>
      ),
    });
  }, [handleRemoveWeek, navigation, theme.danger]);

  const handleDeleteSavedPdf = (pdf: SavedGeneratedPdf) => {
    Alert.alert(
      'Delete Saved PDF',
      `Remove "${pdf.title}" from this week folder?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteGeneratedPdf(pdf.id);
            await loadDates();
          },
        },
      ],
    );
  };

  const handleGenerateWeekPdf = async () => {
    setExporting(true);
    try {
      const resources = await getResourcesForWeek(courseId, weekNumber);
      const pdfTitle = `${courseName} — Week ${weekNumber} Master PDF`;
      const result = await generateMasterPdf({
        title: `${courseName} — ${weekLabel}`,
        subtitle: `Weekly Master PDF (${dates.length} ${
          dates.length === 1 ? 'date' : 'dates'
        })`,
        resources,
        outputDir: getWeekFolderPath(courseId, weekNumber),
      });

      await saveGeneratedPdf({
        scope: 'week',
        courseId,
        weekNumber,
        title: pdfTitle,
        filePath: result.filePath,
        fileSize: result.fileSize,
      });
      await loadDates();

      if (result.skippedFiles.length > 0) {
        Alert.alert(
          'Master PDF Ready (Some Files Skipped)',
          `Could not merge: ${result.skippedFiles.join(', ')}`,
        );
      }

      navigation.navigate('PdfViewer', {
        filePath: result.filePath,
        title: pdfTitle,
      });
    } catch (err: any) {
      Alert.alert(
        'Export Failed',
        err?.message || 'Could not generate Master PDF for this week.',
      );
    } finally {
      setExporting(false);
    }
  };

  const totalFiles = dates.reduce(
    (sum, d) => sum + d.photoCount + d.pdfCount,
    0,
  );

  const openAddDayModal = () => {
    setNewDateKey(toDateKey(new Date()));
    setAddDayVisible(true);
  };

  const setPresetDay = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    setNewDateKey(toDateKey(d));
  };

  const handleCreateDay = async () => {
    const trimmed = newDateKey.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      Alert.alert('Invalid Date', 'Please use YYYY-MM-DD format (for example, 2026-12-12).');
      return;
    }
    await createManualDate(courseId, weekNumber, trimmed, weekLabel);
    setAddDayVisible(false);
    await loadDates();
  };

  const handleDeleteDay = (day: DateFolderGroup) => {
    Alert.alert(
      'Delete Day Folder',
      `Remove "${formatDateKeyFriendly(day.dateKey)}" and all files inside it?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteDateFolder(courseId, weekNumber, day.dateKey);
            await loadDates();
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      <FlatList
        data={dates}
        keyExtractor={item => item.dateKey}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          dates.length > 0 ? (
            <SectionHeader
              title="Day Folders"
              subtitle={`${courseName} • ${totalFiles} ${
                totalFiles === 1 ? 'file' : 'files'
              }`}
              actionLabel={manualMode ? 'Add Day' : undefined}
              actionIcon={manualMode ? 'plus' : undefined}
              onActionPress={manualMode ? openAddDayModal : undefined}
            />
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="calendar-blank-outline"
            title="No day folders in this week."
            description={
              manualMode
                ? 'Add a day folder to save photos and PDFs manually.'
                : 'Add lecture photos or PDFs from the course folder to populate this week.'
            }
            actionLabel={manualMode ? 'Add Day' : undefined}
            onActionPress={manualMode ? openAddDayModal : undefined}
          />
        }
        ListFooterComponent={
          dates.length > 0 ? (
            <View style={styles.footerSections}>
              {/* Master PDF Action Card */}
              <View
                style={[
                  styles.masterCard,
                  {backgroundColor: theme.surface, borderColor: theme.border},
                ]}>
                <View style={styles.masterHeader}>
                  <View
                    style={[
                      styles.masterIconBox,
                      {backgroundColor: theme.surfaceMuted},
                    ]}>
                    <Icon
                      name="file-document-multiple-outline"
                      size={20}
                      color={theme.textPrimary}
                    />
                  </View>
                  <View style={styles.masterText}>
                    <Text
                      style={[styles.masterTitle, {color: theme.textPrimary}]}>
                      Master PDF
                    </Text>
                    <Text
                      style={[styles.masterDesc, {color: theme.textSecondary}]}>
                      Combine all photos and PDFs from this week into one
                      document.
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={handleGenerateWeekPdf}
                  disabled={exporting}
                  style={({pressed}) => [
                    styles.masterBtn,
                    {
                      backgroundColor: theme.ink,
                      opacity: exporting ? 0.6 : pressed ? 0.85 : 1,
                    },
                  ]}>
                  {exporting ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.isDark ? '#111111' : '#FFFFFF'}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.masterBtnText,
                      {color: theme.isDark ? '#111111' : '#FFFFFF'},
                    ]}>
                    {exporting
                      ? 'Generating Weekly Master PDF...'
                      : 'Generate Master PDF for This Week'}
                  </Text>
                </Pressable>
              </View>

              {savedPdfs.length > 0 && (
                <View style={styles.savedSection}>
                  <Text
                    style={[styles.savedHeading, {color: theme.textMuted}]}>
                    Generated PDFs
                  </Text>
                  {savedPdfs.map(pdf => (
                    <SavedPdfCard
                      key={pdf.id}
                      title={pdf.title}
                      meta={`${formatDateKeyFriendly(
                        toDateKey(new Date(pdf.createdAt)),
                      )} • ${formatFileSize(pdf.fileSize)}`}
                      onOpen={() =>
                        navigation.navigate('PdfViewer', {
                          filePath: pdf.filePath,
                          title: pdf.title,
                        })
                      }
                      onShare={() =>
                        sharePdfFile(pdf.filePath, pdf.title).catch(() => {})
                      }
                      onDelete={() => handleDeleteSavedPdf(pdf)}
                    />
                  ))}
                </View>
              )}
            </View>
          ) : undefined
        }
        renderItem={({item}) => {
          const thumbUri = item.previewImagePath
            ? item.previewImagePath.startsWith('file://')
              ? item.previewImagePath
              : `file://${item.previewImagePath}`
            : null;
          return (
            <Pressable
              onPress={() =>
                navigation.navigate('DateDetail', {
                  courseId,
                  courseName,
                  courseColor,
                  weekNumber,
                  weekLabel,
                  dateKey: item.dateKey,
                })
              }
              style={({pressed}) => [
                styles.dateCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              {thumbUri ? (
                <Image source={{uri: thumbUri}} style={styles.thumb} />
              ) : (
                <View
                  style={[
                    styles.thumbFallback,
                    {backgroundColor: `${courseColor}18`},
                  ]}>
                  <Icon
                    name="file-document-outline"
                    size={22}
                    color={courseColor}
                  />
                </View>
              )}

              <View style={styles.dateBody}>
                <Text style={[styles.dateTitle, {color: theme.textPrimary}]}>
                  {formatDateKeyFriendly(item.dateKey)}
                </Text>
                <Text style={[styles.dateSub, {color: theme.textSecondary}]}>
                  {item.photoCount} {item.photoCount === 1 ? 'photo' : 'photos'}{' '}
                  • {item.pdfCount} {item.pdfCount === 1 ? 'PDF' : 'PDFs'}
                </Text>
              </View>
              {manualMode && (
                <Pressable
                  onPress={() => handleDeleteDay(item)}
                  hitSlop={10}
                  style={({pressed}) => [
                    styles.inlineDeleteBtn,
                    {opacity: pressed ? 0.5 : 1},
                  ]}>
                  <Icon
                    name="trash-can-outline"
                    size={18}
                    color={theme.textMuted}
                  />
                </Pressable>
              )}
              <Icon name="chevron-right" size={18} color={theme.textMuted} />
            </Pressable>
          );
        }}
      />

      <Modal
        visible={addDayVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddDayVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {backgroundColor: theme.surface, borderColor: theme.border},
            ]}>
            <Text style={[styles.modalTitle, {color: theme.textPrimary}]}>
              New Day Folder
            </Text>
            <View style={styles.presetRow}>
              {[
                {label: 'Yesterday', offset: -1},
                {label: 'Today', offset: 0},
                {label: 'Tomorrow', offset: 1},
              ].map(preset => (
                <Pressable
                  key={preset.label}
                  onPress={() => setPresetDay(preset.offset)}
                  style={({pressed}) => [
                    styles.presetChip,
                    {
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}>
                  <Text
                    style={[styles.presetChipText, {color: theme.textPrimary}]}>
                    {preset.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.modalLabel, {color: theme.textSecondary}]}>
              Date (YYYY-MM-DD)
            </Text>
            <TextInput
              value={newDateKey}
              onChangeText={setNewDateKey}
              placeholder="2026-12-12"
              placeholderTextColor={theme.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleCreateDay}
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
                onPress={() => setAddDayVisible(false)}
                style={[styles.modalCancelBtn, {borderColor: theme.border}]}>
                <Text
                  style={[styles.modalCancelText, {color: theme.textSecondary}]}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={handleCreateDay}
                style={[styles.modalCreateBtn, {backgroundColor: theme.ink}]}>
                <Text
                  style={[
                    styles.modalCreateText,
                    {color: theme.isDark ? '#111111' : '#FFFFFF'},
                  ]}>
                  Create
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
  listContent: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 16,
    paddingBottom: 36,
  },
  inlineDeleteBtn: {
    padding: 6,
    marginRight: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 14,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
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
  modalCreateBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  modalCreateText: {
    fontSize: 14,
    fontWeight: '600',
  },
  dateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginBottom: 10,
  },
  thumb: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: '#F0F0F0',
    marginRight: 12,
  },
  thumbFallback: {
    width: 50,
    height: 50,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  dateBody: {
    flex: 1,
  },
  dateTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  dateSub: {
    fontSize: 12,
    marginTop: 3,
  },
  footerSections: {
    marginTop: 18,
  },
  masterCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 16,
  },
  masterHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  masterIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  masterText: {
    flex: 1,
  },
  masterTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  masterDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
  masterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.button,
    paddingVertical: 12,
    gap: 8,
  },
  masterBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  savedSection: {
    marginTop: 22,
  },
  savedHeading: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 10,
  },
  headerRemoveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  headerRemoveText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
