import React, {useCallback, useLayoutEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {ImageZoomModal} from '../components/ImageZoomModal';
import {ResourceCard} from '../components/ResourceCard';
import {
  CaptureActionBar,
  EmptyState,
  SavedPdfCard,
  SectionHeader,
} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  deleteCourse,
  deleteGeneratedPdf,
  deleteResource,
  getGeneratedPdfsForCourse,
  getResourcesForCourse,
  getWeeksForCourse,
  SavedGeneratedPdf,
  saveGeneratedPdf,
  updateResourceTitleAndCaption,
} from '../db/database';
import {getCourseFolderPath} from '../services/folderStorage';
import {generateMasterPdf, sharePdfFile} from '../services/masterPdfGenerator';
import {
  pickImagesFromGallery,
  pickPdfsFromDevice,
  savePendingItemsToCourse,
} from '../services/resourceImportService';
import {CourseResource, WeekFolderGroup} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {
  formatDateKeyFriendly,
  formatFileSize,
  toDateKey,
} from '../utils/dateWeekUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'CourseDetail'>;

export const CourseDetailScreen: React.FC<Props> = ({route, navigation}) => {
  const {
    courseId,
    courseName,
    courseColor,
    folderLayout = 'course',
  } = route.params;
  const isNormalFolder = folderLayout === 'normal';
  const theme = useAppTheme();

  const [weeks, setWeeks] = useState<WeekFolderGroup[]>([]);
  const [flatResources, setFlatResources] = useState<CourseResource[]>([]);
  const [selectedImage, setSelectedImage] = useState<CourseResource | null>(
    null,
  );
  const [savedPdfs, setSavedPdfs] = useState<SavedGeneratedPdf[]>([]);
  const [exporting, setExporting] = useState(false);

  const loadWeeks = useCallback(async () => {
    if (isNormalFolder) {
      const files = await getResourcesForCourse(courseId);
      setFlatResources([...files].reverse());
      return;
    }
    const [data, pdfs] = await Promise.all([
      getWeeksForCourse(courseId),
      getGeneratedPdfsForCourse(courseId),
    ]);
    setWeeks(data);
    setSavedPdfs(pdfs);
  }, [courseId, isNormalFolder]);

  useFocusEffect(
    useCallback(() => {
      loadWeeks();
    }, [loadWeeks]),
  );

  const handleRemoveCourse = useCallback(() => {
    Alert.alert(
      'Remove Folder',
      `Remove "${courseName}" and all saved photos, PDFs, and timetable slots inside it? This cannot be undone.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove Folder',
          style: 'destructive',
          onPress: async () => {
            await deleteCourse(courseId);
            navigation.goBack();
          },
        },
      ],
    );
  }, [courseId, courseName, navigation]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={handleRemoveCourse}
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
  }, [handleRemoveCourse, navigation, theme.danger]);

  const handleImportGallery = async () => {
    const items = await pickImagesFromGallery();
    if (items.length === 0) {
      return;
    }
    await savePendingItemsToCourse({courseId, items});
    await loadWeeks();
  };

  const handleImportPdf = async () => {
    const items = await pickPdfsFromDevice();
    if (items.length === 0) {
      return;
    }
    await savePendingItemsToCourse({courseId, items});
    await loadWeeks();
  };

  const handleDeleteSavedPdf = (pdf: SavedGeneratedPdf) => {
    Alert.alert(
      'Delete Saved PDF',
      `Remove "${pdf.title}" from this folder?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteGeneratedPdf(pdf.id);
            await loadWeeks();
          },
        },
      ],
    );
  };

  const handleGenerateCoursePdf = async () => {
    setExporting(true);
    try {
      const resources = await getResourcesForCourse(courseId);
      const pdfTitle = `${courseName} — Complete Course PDF`;
      const result = await generateMasterPdf({
        title: courseName,
        subtitle: `Complete Course Master PDF (${weeks.length} ${
          weeks.length === 1 ? 'week' : 'weeks'
        })`,
        resources,
        outputDir: getCourseFolderPath(courseId),
      });

      await saveGeneratedPdf({
        scope: 'course',
        courseId,
        title: pdfTitle,
        filePath: result.filePath,
        fileSize: result.fileSize,
      });
      await loadWeeks();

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
        err?.message || 'Could not generate Master PDF for this course.',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteFlatResource = (item: CourseResource) => {
    Alert.alert('Delete File', `Remove "${item.title}" from this folder?`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteResource(item.id);
          await loadWeeks();
        },
      },
    ]);
  };

  const handleSaveMetadata = async (
    resourceId: number,
    title: string,
    caption: string,
  ) => {
    await updateResourceTitleAndCaption(resourceId, title, caption);
    await loadWeeks();
  };

  const totalFiles = weeks.reduce(
    (sum, w) => sum + w.photoCount + w.pdfCount,
    0,
  );

  if (isNormalFolder) {
    return (
      <View style={[styles.container, {backgroundColor: theme.background}]}>
        <View style={styles.captureWrap}>
          <CaptureActionBar
            onTakePhoto={() =>
              navigation.navigate('Camera', {preselectedCourseId: courseId})
            }
            onPickGallery={handleImportGallery}
            onImportPdf={handleImportPdf}
          />
        </View>

        <FlatList
          data={flatResources}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            flatResources.length > 0 ? (
              <SectionHeader
                title="Files"
                subtitle={`${flatResources.length} ${
                  flatResources.length === 1 ? 'file' : 'files'
                }`}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              icon="file-outline"
              title="No files yet."
              description="Add photos or PDFs using the buttons above."
            />
          }
          renderItem={({item}) => (
            <ResourceCard
              resource={item}
              onPress={() => {
                if (item.resourceType === 'pdf') {
                  navigation.navigate('PdfViewer', {
                    filePath: item.filePath,
                    title: item.title,
                  });
                } else {
                  setSelectedImage(item);
                }
              }}
              onDelete={() => handleDeleteFlatResource(item)}
            />
          )}
        />

        <ImageZoomModal
          resource={selectedImage}
          onClose={() => setSelectedImage(null)}
          onSaveMetadata={handleSaveMetadata}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      <View style={styles.captureWrap}>
        <CaptureActionBar
          onTakePhoto={() =>
            navigation.navigate('Camera', {preselectedCourseId: courseId})
          }
          onPickGallery={handleImportGallery}
          onImportPdf={handleImportPdf}
        />
      </View>

      <FlatList
        data={weeks}
        keyExtractor={item => String(item.weekNumber)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          weeks.length > 0 ? (
            <SectionHeader
              title="Weekly Folders"
              subtitle={`${weeks.length} ${
                weeks.length === 1 ? 'week' : 'weeks'
              } • ${totalFiles} ${totalFiles === 1 ? 'file' : 'files'}`}
            />
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="folder-clock-outline"
            title="No week folders yet."
            description="Take a photo, import from gallery, or add a PDF document to start organizing this folder by week and date."
          />
        }
        ListFooterComponent={
          weeks.length > 0 ? (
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
                      Combine all lecture photos and PDFs in this folder into
                      one document.
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={handleGenerateCoursePdf}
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
                      ? 'Generating Master PDF...'
                      : 'Generate Complete Course PDF'}
                  </Text>
                </Pressable>
              </View>

              {/* Saved Generated PDFs */}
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
        renderItem={({item}) => (
          <Pressable
            onPress={() =>
              navigation.navigate('WeekDetail', {
                courseId,
                courseName,
                courseColor,
                weekNumber: item.weekNumber,
                weekLabel: item.weekLabel,
              })
            }
            style={({pressed}) => [
              styles.weekCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                opacity: pressed ? 0.78 : 1,
              },
            ]}>
            <View
              style={[styles.weekIcon, {backgroundColor: `${courseColor}18`}]}>
              <Icon name="calendar-week" size={20} color={courseColor} />
            </View>
            <View style={styles.weekBody}>
              <Text style={[styles.weekTitle, {color: theme.textPrimary}]}>
                {item.weekLabel}
              </Text>
              <Text style={[styles.weekMeta, {color: theme.textSecondary}]}>
                {item.dateCount} {item.dateCount === 1 ? 'date' : 'dates'} •{' '}
                {item.photoCount} {item.photoCount === 1 ? 'photo' : 'photos'} •{' '}
                {item.pdfCount} {item.pdfCount === 1 ? 'PDF' : 'PDFs'}
              </Text>
            </View>
            <Icon name="chevron-right" size={18} color={theme.textMuted} />
          </Pressable>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  captureWrap: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 14,
    paddingBottom: 6,
  },
  listContent: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 14,
    paddingBottom: 36,
  },
  weekCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginBottom: 10,
  },
  weekIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  weekBody: {
    flex: 1,
  },
  weekTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  weekMeta: {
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
