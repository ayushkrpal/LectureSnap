import React, {useEffect, useState} from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
} from 'react-native-vision-camera';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  ManualSaveTarget,
  RecommendedFoldersSheet,
} from '../components/RecommendedFoldersSheet';
import {useAppTheme} from '../context/ThemeContext';
import {
  createCourse,
  getAllCourses,
  getAllTimetableSlots,
} from '../db/database';
import {getRecommendedCourses} from '../services/courseRecommender';
import {
  PendingImportItem,
  pickImagesFromGallery,
  savePendingItemsToCourse,
} from '../services/resourceImportService';
import {Course, RecommendedCourse} from '../types/models';
import {RootStackParamList} from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Camera'>;

export const CameraScreen: React.FC<Props> = ({route, navigation}) => {
  const theme = useAppTheme();
  const {
    preselectedCourseId,
    targetDateKey,
    targetWeekNumber,
    targetWeekLabel,
    manualMode = false,
  } = route.params ?? {};

  const device = useCameraDevice('back');
  const {hasPermission, requestPermission} = useCameraPermission();
  const photoOutput = usePhotoOutput({
    quality: 0.9,
    qualityPrioritization: 'balanced',
  });

  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [captured, setCaptured] = useState<PendingImportItem[]>([]);
  const [capturing, setCapturing] = useState(false);

  const [sheetVisible, setSheetVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [recommended, setRecommended] = useState<RecommendedCourse[]>([]);

  useEffect(() => {
    if (!hasPermission) {
      requestPermission();
    }
  }, [hasPermission, requestPermission]);

  const overrideTarget =
    targetDateKey && targetWeekNumber && targetWeekLabel
      ? {
          dateKey: targetDateKey,
          weekNumber: targetWeekNumber,
          weekLabel: targetWeekLabel,
        }
      : undefined;

  const saveDirectlyToCourse = async (
    courseId: number,
    items: PendingImportItem[],
    manualTarget?: ManualSaveTarget,
  ) => {
    setSaving(true);
    try {
      await savePendingItemsToCourse({
        courseId,
        items,
        overrideTarget: manualTarget ?? overrideTarget,
      });
      navigation.goBack();
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save photos.');
    } finally {
      setSaving(false);
    }
  };

  const openRecommendationSheet = async () => {
    const [courses, slots] = await Promise.all([
      getAllCourses('course'),
      getAllTimetableSlots(),
    ]);
    setAllCourses(courses);
    setRecommended(getRecommendedCourses(courses, slots, new Date(), 6));
    setSheetVisible(true);
  };

  const handleTakePhoto = async () => {
    if (capturing) {
      return;
    }
    setCapturing(true);
    try {
      const photoFile = await photoOutput.capturePhotoToFile(
        {flashMode: flash},
        {},
      );
      const item: PendingImportItem = {
        uri: photoFile.filePath.startsWith('file://')
          ? photoFile.filePath
          : `file://${photoFile.filePath}`,
        resourceType: 'image',
        originalName: `snap_${Date.now()}.jpg`,
      };
      setCaptured(prev => [...prev, item]);
    } catch (err: any) {
      Alert.alert('Camera Error', err?.message || 'Could not capture photo.');
    } finally {
      setCapturing(false);
    }
  };

  const handlePickGallery = async () => {
    const items = await pickImagesFromGallery();
    if (items.length === 0) {
      return;
    }
    const merged = [...captured, ...items];
    setCaptured(merged);
    if (preselectedCourseId) {
      await saveDirectlyToCourse(preselectedCourseId, merged);
    } else {
      await openRecommendationSheet();
    }
  };

  const handleDone = async () => {
    if (captured.length === 0) {
      navigation.goBack();
      return;
    }
    if (preselectedCourseId) {
      await saveDirectlyToCourse(preselectedCourseId, captured);
    } else {
      await openRecommendationSheet();
    }
  };

  const handleSelectCourse = async (
    course: Course,
    manualTarget?: ManualSaveTarget,
  ) => {
    setSheetVisible(false);
    await saveDirectlyToCourse(course.id, captured, manualTarget);
  };

  const handleCreateAndSelect = async (
    courseName: string,
    manualTarget?: ManualSaveTarget,
  ) => {
    setSaving(true);
    try {
      const created = await createCourse(courseName, undefined, 'other');
      setSheetVisible(false);
      await saveDirectlyToCourse(created.id, captured, manualTarget);
    } catch (err: any) {
      Alert.alert('Could Not Create Course', err?.message || 'Try again.');
      setSaving(false);
    }
  };

  if (!hasPermission) {
    return (
      <SafeAreaView
        style={[styles.fallbackContainer, {backgroundColor: theme.background}]}>
        <Icon name="camera-off-outline" size={48} color={theme.textMuted} />
        <Text style={[styles.fallbackTitle, {color: theme.textPrimary}]}>
          Camera Permission Required
        </Text>
        <Text style={[styles.fallbackText, {color: theme.textSecondary}]}>
          Allow camera access to snap whiteboard and notebook photos, or import
          existing photos from your gallery instead.
        </Text>
        <Pressable
          onPress={requestPermission}
          style={[styles.fallbackBtn, {backgroundColor: theme.primary}]}>
          <Text style={[styles.fallbackBtnText, {color: theme.primaryText}]}>
            Grant Camera Permission
          </Text>
        </Pressable>
        <Pressable onPress={handlePickGallery} style={styles.galleryLink}>
          <Text style={[styles.galleryLinkText, {color: theme.primary}]}>
            Import from Gallery Instead
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (!device) {
    return (
      <SafeAreaView
        style={[styles.fallbackContainer, {backgroundColor: theme.background}]}>
        <Text style={[styles.fallbackTitle, {color: theme.textPrimary}]}>
          No Camera Available
        </Text>
        <Pressable
          onPress={handlePickGallery}
          style={[styles.fallbackBtn, {backgroundColor: theme.primary}]}>
          <Text style={[styles.fallbackBtnText, {color: theme.primaryText}]}>
            Import from Gallery
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.cameraRoot}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={!sheetVisible}
        outputs={[photoOutput]}
      />

      <SafeAreaView style={styles.overlay}>
        <View style={styles.topControls}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.circleBtn}>
            <Icon name="close" size={24} color="#FFFFFF" />
          </Pressable>

          <View style={styles.counterBadge}>
            <Text style={styles.counterText}>
              {captured.length === 0
                ? 'Ready to snap'
                : `${captured.length} ${
                    captured.length === 1 ? 'photo' : 'photos'
                  } captured`}
            </Text>
          </View>

          <Pressable
            onPress={() => setFlash(f => (f === 'off' ? 'on' : 'off'))}
            style={styles.circleBtn}>
            <Icon
              name={flash === 'on' ? 'flash' : 'flash-off'}
              size={22}
              color="#FFFFFF"
            />
          </Pressable>
        </View>

        <View style={styles.bottomControls}>
          <Pressable onPress={handlePickGallery} style={styles.sideAction}>
            <Icon name="image-multiple-outline" size={24} color="#FFFFFF" />
            <Text style={styles.sideActionText}>Gallery</Text>
          </Pressable>

          <Pressable
            onPress={handleTakePhoto}
            disabled={capturing}
            style={({pressed}) => [
              styles.shutterOuter,
              {opacity: pressed || capturing ? 0.7 : 1},
            ]}>
            <View style={styles.shutterInner} />
          </Pressable>

          <Pressable
            onPress={handleDone}
            disabled={captured.length === 0 || saving}
            style={[
              styles.savePill,
              {
                backgroundColor:
                  captured.length > 0 ? '#4F46E5' : 'rgba(255,255,255,0.2)',
              },
            ]}>
            <Text style={styles.savePillText}>
              {captured.length > 0 ? `Save (${captured.length})` : 'Save'}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>

      <RecommendedFoldersSheet
        visible={sheetVisible}
        itemSummary={`${captured.length} ${
          captured.length === 1 ? 'photo' : 'photos'
        } ready to save`}
        recommended={recommended}
        allCourses={allCourses}
        saving={saving}
        manualMode={manualMode}
        onSelectCourse={handleSelectCourse}
        onCreateAndSelectCourse={handleCreateAndSelect}
        onClose={() => setSheetVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  cameraRoot: {
    flex: 1,
    backgroundColor: '#000000',
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 16,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBadge: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    paddingHorizontal: 8,
  },
  sideAction: {
    width: 80,
    alignItems: 'center',
    gap: 4,
  },
  sideActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
  },
  savePill: {
    width: 84,
    paddingVertical: 12,
    borderRadius: 22,
    alignItems: 'center',
  },
  savePillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  fallbackContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  fallbackTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 14,
  },
  fallbackText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },
  fallbackBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  fallbackBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  galleryLink: {
    marginTop: 16,
    padding: 8,
  },
  galleryLinkText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
