import React, {useCallback, useState} from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {CourseFolderCard} from '../components/CourseFolderCard';
import {
  ManualSaveTarget,
  RecommendedFoldersSheet,
} from '../components/RecommendedFoldersSheet';
import {
  CaptureActionBar,
  EmptyState,
  SectionHeader,
  SegmentedControl,
} from '../components/ui';
import {COURSE_PALETTE, pickCourseColor, RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {
  createCourse,
  deleteCourse,
  getAllCourses,
  getAllTimetableSlots,
  getCoursesWithStats,
  getSetting,
  setSetting,
} from '../db/database';
import {getRecommendedCourses} from '../services/courseRecommender';
import {
  PendingImportItem,
  pickImagesFromGallery,
  pickPdfsFromDevice,
  savePendingItemsToCourse,
} from '../services/resourceImportService';
import {
  Course,
  CourseWithStats,
  FolderLayout,
  RecommendedCourse,
} from '../types/models';
import {RootStackParamList} from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'FolderHub'>;

export const FolderHubScreen: React.FC<Props> = ({route, navigation}) => {
  const {category} = route.params;
  const isCourseMode = category === 'course';
  const theme = useAppTheme();

  const [folders, setFolders] = useState<CourseWithStats[]>([]);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [recommended, setRecommended] = useState<RecommendedCourse[]>([]);
  const [pendingItems, setPendingItems] = useState<PendingImportItem[]>([]);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoMode, setAutoMode] = useState(true);

  const [addFolderVisible, setAddFolderVisible] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(COURSE_PALETTE[0]);
  const [newFolderLayout, setNewFolderLayout] =
    useState<FolderLayout>('normal');

  const loadData = useCallback(async () => {
    const [stats, baseAll, slots, savedAuto] = await Promise.all([
      getCoursesWithStats(category),
      getAllCourses(),
      getAllTimetableSlots(),
      getSetting('auto_sort_enabled'),
    ]);
    const courseOnly = baseAll.filter(c => c.category !== 'other');
    setFolders(stats);
    setAllCourses(isCourseMode ? courseOnly : baseAll);
    setAutoMode(savedAuto !== '0');
    setRecommended(getRecommendedCourses(courseOnly, slots, new Date(), 6));
  }, [category, isCourseMode]);

  const handleToggleAuto = async (next: boolean) => {
    setAutoMode(next);
    await setSetting('auto_sort_enabled', next ? '1' : '0');
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const openPickerForItems = async (items: PendingImportItem[]) => {
    if (items.length === 0) {
      return;
    }
    const [baseAll, slots] = await Promise.all([
      getAllCourses(),
      getAllTimetableSlots(),
    ]);
    const courseOnly = baseAll.filter(c => c.category !== 'other');
    setAllCourses(isCourseMode ? courseOnly : baseAll);
    setRecommended(getRecommendedCourses(courseOnly, slots, new Date(), 6));
    setPendingItems(items);
    setSheetVisible(true);
  };

  const handleImportGallery = async () => {
    try {
      const items = await pickImagesFromGallery();
      await openPickerForItems(items);
    } catch (err: any) {
      Alert.alert(
        'Gallery Import Failed',
        err?.message || 'Could not import photos from gallery.',
      );
    }
  };

  const handleImportPdf = async () => {
    try {
      const items = await pickPdfsFromDevice();
      await openPickerForItems(items);
    } catch (err: any) {
      Alert.alert(
        'PDF Import Failed',
        err?.message || 'Could not import PDF documents.',
      );
    }
  };

  const handleSelectCourse = async (
    course: Course,
    manualTarget?: ManualSaveTarget,
  ) => {
    setSaving(true);
    try {
      const saved = await savePendingItemsToCourse({
        courseId: course.id,
        items: pendingItems,
        overrideTarget: manualTarget,
      });
      setSheetVisible(false);
      setPendingItems([]);
      await loadData();
      if (saved.length > 0) {
        const first = saved[0];
        Alert.alert(
          'Saved to Folder',
          `Added ${saved.length} ${
            saved.length === 1 ? 'file' : 'files'
          } to ${course.name} (${first.weekLabel}).`,
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Save Failed',
        err?.message || 'Could not save files to this folder.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAndSelect = async (
    folderName: string,
    manualTarget?: ManualSaveTarget,
  ) => {
    setSaving(true);
    try {
      const created = await createCourse(folderName, undefined, 'other');
      await handleSelectCourse(created, manualTarget);
    } catch (err: any) {
      Alert.alert('Could Not Create Folder', err?.message || 'Try again.');
      setSaving(false);
    }
  };

  const openAddFolderModal = () => {
    setNewFolderName('');
    setNewFolderColor(pickCourseColor(folders.length));
    setNewFolderLayout(isCourseMode ? 'course' : 'normal');
    setAddFolderVisible(true);
  };

  const handleCreateManualFolder = async () => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      Alert.alert('Folder Name Required', 'Please enter a name for the folder.');
      return;
    }
    const alreadyExists = allCourses.some(
      c => c.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (alreadyExists) {
      Alert.alert(
        'Folder Already Exists',
        `A folder named "${trimmed}" already exists.`,
      );
      return;
    }
    try {
      await createCourse(
        trimmed,
        newFolderColor,
        isCourseMode ? 'course' : 'other',
        isCourseMode ? 'course' : newFolderLayout,
      );
      setAddFolderVisible(false);
      setNewFolderName('');
      await loadData();
    } catch (err: any) {
      Alert.alert(
        'Could Not Create Folder',
        err?.message || 'Please try again.',
      );
    }
  };

  const confirmDeleteFolder = (folder: CourseWithStats) => {
    Alert.alert(
      'Remove Folder',
      `Remove "${folder.name}" and all photos and PDFs inside it?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove Folder',
          style: 'destructive',
          onPress: async () => {
            await deleteCourse(folder.id);
            await loadData();
          },
        },
      ],
    );
  };

  const pendingSummary =
    pendingItems.length === 1
      ? `1 file ready to save (${pendingItems[0].originalName})`
      : `${pendingItems.length} files ready to save`;

  const gridData: Array<CourseWithStats | null> =
    folders.length % 2 === 1 ? [...folders, null] : folders;

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      {isCourseMode && autoMode && (
        <View style={styles.captureWrap}>
          <CaptureActionBar
            onTakePhoto={() =>
              navigation.navigate('Camera', {manualMode: false})
            }
            onPickGallery={handleImportGallery}
            onImportPdf={handleImportPdf}
          />
        </View>
      )}

      <FlatList
        data={gridData}
        keyExtractor={(item, index) =>
          item ? String(item.id) : `spacer_${index}`
        }
        numColumns={2}
        contentContainerStyle={styles.gridContent}
        columnWrapperStyle={styles.gridRow}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          isCourseMode ? (
            <View>
              <View style={styles.courseHeaderRow}>
                <View style={styles.courseHeaderLeft}>
                  <Text
                    style={[
                      styles.courseHeaderTitle,
                      {color: theme.textPrimary},
                    ]}>
                    Course Folders
                  </Text>
                  <Text
                    style={[
                      styles.courseHeaderSub,
                      {color: theme.textSecondary},
                    ]}>
                    {autoMode ? 'Auto-sorting by schedule' : 'Manual folders'}
                  </Text>
                </View>
                <View
                  style={[
                    styles.autoTogglePill,
                    {
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                    },
                  ]}>
                  <Text
                    style={[
                      styles.autoToggleText,
                      {color: theme.textPrimary},
                    ]}>
                    Auto
                  </Text>
                  <Switch
                    value={autoMode}
                    onValueChange={handleToggleAuto}
                    trackColor={{false: theme.border, true: theme.primary}}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>
              {!autoMode && (
                <Pressable
                  onPress={openAddFolderModal}
                  style={({pressed}) => [
                    styles.manualAddBtn,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}>
                  <Icon
                    name="folder-plus-outline"
                    size={18}
                    color={theme.textPrimary}
                  />
                  <Text
                    style={[
                      styles.manualAddBtnText,
                      {color: theme.textPrimary},
                    ]}>
                    Add Folder
                  </Text>
                </Pressable>
              )}
            </View>
          ) : folders.length > 0 ? (
            <SectionHeader
              title="Custom Folders"
              subtitle="Projects, lab manuals and personal notes"
              actionLabel="Add Folder"
              actionIcon="plus"
              onActionPress={openAddFolderModal}
            />
          ) : undefined
        }
        ListEmptyComponent={
          isCourseMode ? (
            autoMode ? (
              <EmptyState
                icon="folder-outline"
                title="No course folders yet."
                description="Upload your weekly class routine to automatically create folders for every course."
                actionLabel="Upload Routine"
                onActionPress={() => navigation.navigate('UploadRoutine')}
              />
            ) : (
              <EmptyState
                icon="folder-plus-outline"
                title="No folders yet."
                description="Add a folder to organize weeks, days, and files manually."
                actionLabel="Add Folder"
                onActionPress={openAddFolderModal}
              />
            )
          ) : (
            <EmptyState
              icon="folder-plus-outline"
              title="No folders yet."
              description="Add your first custom folder for projects, lab manuals, or personal notes."
              actionLabel="Add Folder"
              onActionPress={openAddFolderModal}
            />
          )
        }
        renderItem={({item}) => (
          <View style={styles.gridCell}>
            {item ? (
              <CourseFolderCard
                course={item}
                onPress={() =>
                  navigation.navigate('CourseDetail', {
                    courseId: item.id,
                    courseName: item.name,
                    courseColor: item.color,
                    folderLayout: item.folderLayout ?? 'course',
                  })
                }
                onLongPress={() => confirmDeleteFolder(item)}
                onDelete={
                  isCourseMode && !autoMode
                    ? () => confirmDeleteFolder(item)
                    : undefined
                }
              />
            ) : null}
          </View>
        )}
      />

      {isCourseMode && (
        <RecommendedFoldersSheet
          visible={sheetVisible}
          itemSummary={pendingSummary}
          recommended={recommended}
          allCourses={allCourses}
          saving={saving}
          manualMode={!autoMode}
          onSelectCourse={handleSelectCourse}
          onCreateAndSelectCourse={handleCreateAndSelect}
          onClose={() => {
            setSheetVisible(false);
            setPendingItems([]);
          }}
        />
      )}

      {(!isCourseMode || !autoMode) && (
        <Modal
          visible={addFolderVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setAddFolderVisible(false)}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                {backgroundColor: theme.surface, borderColor: theme.border},
              ]}>
              <Text style={[styles.modalTitle, {color: theme.textPrimary}]}>
                New Folder
              </Text>
              <TextInput
                value={newFolderName}
                onChangeText={setNewFolderName}
                placeholder={
                  isCourseMode
                    ? 'For example, Physics or CS101'
                    : 'For example, Projects or Lab Manuals'
                }
                placeholderTextColor={theme.textMuted}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleCreateManualFolder}
                style={[
                  styles.modalInput,
                  {
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
              {!isCourseMode && (
                <>
                  <Text
                    style={[styles.colorLabel, {color: theme.textSecondary}]}>
                    Folder Type
                  </Text>
                  <View style={styles.layoutPickerWrap}>
                    <SegmentedControl
                      value={newFolderLayout}
                      onChange={setNewFolderLayout}
                      options={[
                        {key: 'normal', label: 'Normal', icon: 'file-outline'},
                        {
                          key: 'course',
                          label: 'Course',
                          icon: 'school-outline',
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.layoutHint,
                        {color: theme.textSecondary},
                      ]}>
                      {newFolderLayout === 'normal'
                        ? 'Direct list of PDFs and photos in order.'
                        : 'Week and date folders with Master PDF and Daily Summary.'}
                    </Text>
                  </View>
                </>
              )}

              <Text style={[styles.colorLabel, {color: theme.textSecondary}]}>
                Icon Accent Colour
              </Text>
              <View style={styles.colorRow}>
                {COURSE_PALETTE.map(color => {
                  const selected = color === newFolderColor;
                  return (
                    <Pressable
                      key={color}
                      onPress={() => setNewFolderColor(color)}
                      style={[
                        styles.colorDot,
                        {backgroundColor: color},
                        selected && {
                          borderWidth: 2,
                          borderColor: theme.ink,
                        },
                      ]}>
                      {selected && (
                        <Icon name="check" size={14} color="#FFFFFF" />
                      )}
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setAddFolderVisible(false)}
                  style={[styles.modalCancelBtn, {borderColor: theme.border}]}>
                  <Text
                    style={[
                      styles.modalCancelText,
                      {color: theme.textSecondary},
                    ]}>
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleCreateManualFolder}
                  style={[
                    styles.modalCreateBtn,
                    {backgroundColor: theme.ink},
                  ]}>
                  <Text
                    style={[
                      styles.modalCreateText,
                      {color: theme.isDark ? '#111111' : '#FFFFFF'},
                    ]}>
                    Create Folder
                  </Text>
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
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
  gridContent: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 14,
    paddingBottom: 32,
  },
  gridRow: {
    gap: 12,
    marginBottom: 12,
  },
  gridCell: {
    flex: 1,
  },
  courseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  courseHeaderLeft: {
    flex: 1,
    paddingRight: 10,
  },
  courseHeaderTitle: {
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  courseHeaderSub: {
    fontSize: 12,
    marginTop: 2,
  },
  autoTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: 4,
    borderRadius: RADIUS.button,
    borderWidth: 1,
  },
  autoToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  manualAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: RADIUS.button,
    borderWidth: 1,
    marginBottom: 14,
  },
  manualAddBtnText: {
    fontSize: 14,
    fontWeight: '600',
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
  modalInput: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    marginBottom: 16,
  },
  colorLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 8,
  },
  layoutPickerWrap: {
    marginBottom: 16,
  },
  layoutHint: {
    fontSize: 12,
    marginTop: 6,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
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
});
