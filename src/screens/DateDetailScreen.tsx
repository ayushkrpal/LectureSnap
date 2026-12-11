import React, {useCallback, useEffect, useLayoutEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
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
  SectionHeader,
} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  addResource,
  deleteDateFolder,
  deleteResource,
  getResourcesForDate,
  getSetting,
  updateResourceTitleAndCaption,
} from '../db/database';
import {generateDailySummaryPdf} from '../services/dailySummaryService';
import {
  pickImagesFromGallery,
  pickPdfsFromDevice,
  savePendingItemsToCourse,
} from '../services/resourceImportService';
import {CourseResource} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {formatDateKeyFriendly} from '../utils/dateWeekUtils';

const AI_LOADING_STAGES = [
  'Analyzing your lecture materials...',
  'Extracting key concepts...',
  'Preparing your study notes...',
];

type Props = NativeStackScreenProps<RootStackParamList, 'DateDetail'>;

export const DateDetailScreen: React.FC<Props> = ({route, navigation}) => {
  const {
    courseId,
    courseName,
    weekNumber,
    weekLabel,
    dateKey,
  } = route.params;
  const theme = useAppTheme();

  const [resources, setResources] = useState<CourseResource[]>([]);
  const [selectedImage, setSelectedImage] = useState<CourseResource | null>(
    null,
  );
  const [summarizing, setSummarizing] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    if (!summarizing) {
      setStageIndex(0);
      return;
    }
    const interval = setInterval(() => {
      setStageIndex(prev => (prev + 1) % AI_LOADING_STAGES.length);
    }, 2400);
    return () => clearInterval(interval);
  }, [summarizing]);

  const loadResources = useCallback(async () => {
    const data = await getResourcesForDate(courseId, dateKey);
    setResources(data);
  }, [courseId, dateKey]);

  useFocusEffect(
    useCallback(() => {
      loadResources();
    }, [loadResources]),
  );

  const handleRemoveDate = useCallback(() => {
    Alert.alert(
      'Remove Date Folder',
      `Remove "${formatDateKeyFriendly(dateKey)}" and all saved photos and PDFs inside it? This cannot be undone.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove Folder',
          style: 'destructive',
          onPress: async () => {
            await deleteDateFolder(courseId, weekNumber, dateKey);
            navigation.goBack();
          },
        },
      ],
    );
  }, [courseId, dateKey, navigation, weekNumber]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={handleRemoveDate}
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
  }, [handleRemoveDate, navigation, theme.danger]);

  const overrideTarget = {weekNumber, weekLabel, dateKey};

  const handleImportGallery = async () => {
    const items = await pickImagesFromGallery();
    if (items.length === 0) {
      return;
    }
    await savePendingItemsToCourse({courseId, items, overrideTarget});
    await loadResources();
  };

  const handleImportPdf = async () => {
    const items = await pickPdfsFromDevice();
    if (items.length === 0) {
      return;
    }
    await savePendingItemsToCourse({courseId, items, overrideTarget});
    await loadResources();
  };

  const handleDelete = (item: CourseResource) => {
    Alert.alert(
      'Delete File',
      `Remove "${item.title}" from this date folder?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteResource(item.id);
            await loadResources();
          },
        },
      ],
    );
  };

  const handleSaveMetadata = async (
    resourceId: number,
    title: string,
    caption: string,
  ) => {
    await updateResourceTitleAndCaption(resourceId, title, caption);
    await loadResources();
  };

  const handleGenerateDailySummary = async () => {
    const geminiKey = (await getSetting('gemini_api_key')) ?? '';
    const groqKey = (await getSetting('groq_api_key')) ?? '';
    if (!geminiKey.trim() && !groqKey.trim()) {
      Alert.alert(
        'API Key Needed',
        'Please add a Gemini or Groq API key in Settings to generate a daily summary PDF.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Go to Settings',
            onPress: () => navigation.navigate('MainTabs'),
          },
        ],
      );
      return;
    }

    setSummarizing(true);
    try {
      const result = await generateDailySummaryPdf({
        courseId,
        courseName,
        weekNumber,
        dateKey,
        dateLabel: formatDateKeyFriendly(dateKey),
        resources,
        keys: {geminiKey, groqKey},
      });
      await addResource({
        courseId,
        resourceType: 'pdf',
        title: result.title,
        weekNumber,
        weekLabel,
        dateKey,
        filePath: result.filePath,
        fileSize: result.fileSize,
        caption: 'Generated daily summary',
      });
      await loadResources();
      navigation.navigate('PdfViewer', {
        filePath: result.filePath,
        title: result.title,
      });
    } catch (err: any) {
      Alert.alert(
        'Summary Failed',
        err?.message || 'Could not generate a daily summary for these files.',
      );
    } finally {
      setSummarizing(false);
    }
  };

  const photoCount = resources.filter(r => r.resourceType === 'image').length;
  const pdfCount = resources.filter(r => r.resourceType === 'pdf').length;

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      <View style={styles.captureWrap}>
        <CaptureActionBar
          onTakePhoto={() =>
            navigation.navigate('Camera', {
              preselectedCourseId: courseId,
              targetDateKey: dateKey,
              targetWeekNumber: weekNumber,
              targetWeekLabel: weekLabel,
            })
          }
          onPickGallery={handleImportGallery}
          onImportPdf={handleImportPdf}
        />
      </View>

      <FlatList
        data={resources}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          resources.length > 0 ? (
            <SectionHeader
              title={courseName}
              subtitle={`${photoCount} ${
                photoCount === 1 ? 'photo' : 'photos'
              } • ${pdfCount} ${pdfCount === 1 ? 'PDF' : 'PDFs'}`}
            />
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyState
            icon="file-outline"
            title="No files in this date folder."
            description="Snap whiteboard photos or import PDFs using the buttons above."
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
            onDelete={() => handleDelete(item)}
          />
        )}
      />

      {resources.length > 0 && (
        <View
          style={[
            styles.footer,
            {backgroundColor: theme.surface, borderTopColor: theme.border},
          ]}>
          <Pressable
            onPress={handleGenerateDailySummary}
            disabled={summarizing}
            style={({pressed}) => [
              styles.aiBtn,
              {
                backgroundColor: theme.purpleSoft,
                borderColor: theme.purple,
                opacity: summarizing ? 0.65 : pressed ? 0.8 : 1,
              },
            ]}>
            <Icon name="auto-fix" size={18} color={theme.purple} />
            <Text style={[styles.aiBtnText, {color: theme.purple}]}>
              Generate Daily Summary PDF
            </Text>
          </Pressable>
        </View>
      )}

      {/* Elegant AI Summary Loading Modal */}
      <Modal visible={summarizing} transparent animationType="fade">
        <View style={styles.loadingBackdrop}>
          <View
            style={[
              styles.loadingCard,
              {backgroundColor: theme.surface, borderColor: theme.border},
            ]}>
            <View
              style={[
                styles.loadingIconBox,
                {backgroundColor: theme.purpleSoft},
              ]}>
              <ActivityIndicator size="small" color={theme.purple} />
            </View>
            <Text style={[styles.loadingTitle, {color: theme.textPrimary}]}>
              Daily Summary
            </Text>
            <Text style={[styles.loadingStage, {color: theme.textSecondary}]}>
              {AI_LOADING_STAGES[stageIndex]}
            </Text>
          </View>
        </View>
      </Modal>

      <ImageZoomModal
        resource={selectedImage}
        onClose={() => setSelectedImage(null)}
        onSaveMetadata={handleSaveMetadata}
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
    paddingBottom: 28,
  },
  footer: {
    paddingHorizontal: SPACING.screen,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.button,
    borderWidth: 1,
    paddingVertical: 13,
    gap: 8,
  },
  aiBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  loadingBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.38)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  loadingCard: {
    width: '100%',
    borderRadius: RADIUS.card,
    borderWidth: 1,
    paddingVertical: 26,
    paddingHorizontal: 22,
    alignItems: 'center',
  },
  loadingIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  loadingTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  loadingStage: {
    fontSize: 13,
    marginTop: 6,
    textAlign: 'center',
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
