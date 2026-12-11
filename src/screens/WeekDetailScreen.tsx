import React, {useCallback, useLayoutEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {EmptyState, SavedPdfCard, SectionHeader} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  deleteGeneratedPdf,
  deleteWeekFolder,
  getDatesForWeek,
  getGeneratedPdfsForWeek,
  getResourcesForWeek,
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

  const loadDates = useCallback(async () => {
    const [data, pdfs] = await Promise.all([
      getDatesForWeek(courseId, weekNumber),
      getGeneratedPdfsForWeek(courseId, weekNumber),
    ]);
    setDates(data);
    setSavedPdfs(pdfs);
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
              title="Date Folders"
              subtitle={`${courseName} • ${totalFiles} ${
                totalFiles === 1 ? 'file' : 'files'
              }`}
            />
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="calendar-blank-outline"
            title="No date folders in this week."
            description="Add lecture photos or PDFs from the course folder to populate this week."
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
              <Icon name="chevron-right" size={18} color={theme.textMuted} />
            </Pressable>
          );
        }}
      />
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
