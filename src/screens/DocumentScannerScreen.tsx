import React, {useCallback, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import {useFocusEffect} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {EmptyState, SavedPdfCard, SectionHeader} from '../components/ui';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {deleteResource} from '../db/database';
import {
  generateScannedPdf,
  getCamScannerPdfs,
  PageCrop,
  ScannedPage,
} from '../services/documentScannerService';
import {sharePdfFile} from '../services/masterPdfGenerator';
import {CourseResource} from '../types/models';
import {RootStackParamList} from '../types/navigation';
import {
  formatDateKeyFriendly,
  formatFileSize,
  toDateKey,
} from '../utils/dateWeekUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'DocumentScanner'>;

const ZERO_CROP: PageCrop = {top: 0, bottom: 0, left: 0, right: 0};

export const DocumentScannerScreen: React.FC<Props> = ({navigation}) => {
  const theme = useAppTheme();

  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [docTitle, setDocTitle] = useState(
    `Scan — ${formatDateKeyFriendly(toDateKey(new Date()))}`,
  );
  const [generating, setGenerating] = useState(false);
  const [savedScans, setSavedScans] = useState<CourseResource[]>([]);

  const [croppingPage, setCroppingPage] = useState<ScannedPage | null>(null);
  const [cropDraft, setCropDraft] = useState<PageCrop>(ZERO_CROP);

  const loadSavedScans = useCallback(async () => {
    const pdfs = await getCamScannerPdfs();
    setSavedScans(pdfs);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSavedScans();
    }, [loadSavedScans]),
  );

  const handleScanCamera = async () => {
    try {
      const res = await launchCamera({
        mediaType: 'photo',
        quality: 1,
        saveToPhotos: false,
      });
      const asset = res.assets?.[0];
      if (asset?.uri) {
        const newPage: ScannedPage = {
          id: `scan_${Date.now()}`,
          uri: asset.uri,
          crop: {...ZERO_CROP},
          rotation: 0,
        };
        setPages(prev => [...prev, newPage]);
      }
    } catch (err: any) {
      Alert.alert(
        'Camera Unavailable',
        err?.message || 'Could not open the camera.',
      );
    }
  };

  const handlePickGallery = async () => {
    try {
      const res = await launchImageLibrary({
        mediaType: 'photo',
        quality: 1,
        selectionLimit: 0,
      });
      const assets = res.assets ?? [];
      if (assets.length > 0) {
        const added: ScannedPage[] = assets
          .filter(a => Boolean(a.uri))
          .map((a, idx) => ({
            id: `scan_${Date.now()}_${idx}`,
            uri: a.uri!,
            crop: {...ZERO_CROP},
            rotation: 0,
          }));
        setPages(prev => [...prev, ...added]);
      }
    } catch (err: any) {
      Alert.alert(
        'Gallery Import Failed',
        err?.message || 'Could not pick images from gallery.',
      );
    }
  };

  const openCropModal = (page: ScannedPage) => {
    setCroppingPage(page);
    setCropDraft({...page.crop});
  };

  const adjustEdge = (edge: keyof PageCrop, delta: number) => {
    setCropDraft(prev => {
      const nextVal = Math.max(
        0,
        Math.min(0.4, Number((prev[edge] + delta).toFixed(2))),
      );
      return {...prev, [edge]: nextVal};
    });
  };

  const applyCrop = () => {
    if (!croppingPage) {
      return;
    }
    setPages(prev =>
      prev.map(p =>
        p.id === croppingPage.id ? {...p, crop: {...cropDraft}} : p,
      ),
    );
    setCroppingPage(null);
  };

  const rotatePage = (id: string) => {
    setPages(prev =>
      prev.map(p =>
        p.id === id
          ? {...p, rotation: ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270}
          : p,
      ),
    );
  };

  const movePage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= pages.length) {
      return;
    }
    setPages(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const removePage = (id: string) => {
    setPages(prev => prev.filter(p => p.id !== id));
  };

  const handleGeneratePdf = async () => {
    if (pages.length === 0) {
      Alert.alert('No Pages', 'Scan or import at least one page first.');
      return;
    }
    setGenerating(true);
    try {
      const result = await generateScannedPdf({
        title: docTitle,
        pages,
      });
      setPages([]);
      await loadSavedScans();
      navigation.navigate('PdfViewer', {
        filePath: result.filePath,
        title: result.title,
      });
    } catch (err: any) {
      Alert.alert(
        'Export Failed',
        err?.message || 'Could not generate scanned PDF.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteSavedScan = (item: CourseResource) => {
    Alert.alert(
      'Delete Scanned PDF',
      `Remove "${item.title}" from the CamScanner folder?`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteResource(item.id);
            await loadSavedScans();
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, {backgroundColor: theme.background}]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {/* Capture Actions */}
        <View style={styles.captureRow}>
          <Pressable
            onPress={handleScanCamera}
            style={({pressed}) => [
              styles.captureBtn,
              {
                backgroundColor: theme.ink,
                borderColor: theme.ink,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <Icon
              name="camera-outline"
              size={19}
              color={theme.isDark ? '#111111' : '#FFFFFF'}
            />
            <Text
              style={[
                styles.captureBtnText,
                {color: theme.isDark ? '#111111' : '#FFFFFF'},
              ]}>
              Scan Page
            </Text>
          </Pressable>

          <Pressable
            onPress={handlePickGallery}
            style={({pressed}) => [
              styles.captureBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <Icon
              name="image-multiple-outline"
              size={19}
              color={theme.textPrimary}
            />
            <Text
              style={[styles.captureBtnText, {color: theme.textPrimary}]}>
              From Gallery
            </Text>
          </Pressable>
        </View>

        {/* Collected Pages Queue */}
        {pages.length > 0 && (
          <View style={styles.queueSection}>
            <SectionHeader
              title="Pages"
              subtitle={`${pages.length} ${
                pages.length === 1 ? 'page' : 'pages'
              }`}
              actionLabel="Clear"
              onActionPress={() => setPages([])}
            />

            <TextInput
              value={docTitle}
              onChangeText={setDocTitle}
              placeholder="Document name"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.titleInput,
                {
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />

            {pages.map((page, index) => {
              const isCropped =
                page.crop.top > 0 ||
                page.crop.bottom > 0 ||
                page.crop.left > 0 ||
                page.crop.right > 0;
              return (
                <View
                  key={page.id}
                  style={[
                    styles.pageCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}>
                  <View style={styles.pageThumbWrap}>
                    <Image
                      source={{uri: page.uri}}
                      style={[
                        styles.pageThumb,
                        {transform: [{rotate: `${page.rotation}deg`}]},
                      ]}
                    />
                  </View>
                  <View style={styles.pageInfo}>
                    <Text
                      style={[styles.pageLabel, {color: theme.textPrimary}]}>
                      Page {index + 1}
                    </Text>
                    <Text
                      style={[styles.pageStatus, {color: theme.textSecondary}]}>
                      {isCropped ? 'Cropped' : 'Full frame'}
                      {page.rotation !== 0 ? ` • ${page.rotation}°` : ''}
                    </Text>
                    <View style={styles.pageControls}>
                      <Pressable
                        onPress={() => openCropModal(page)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: isCropped
                              ? theme.primarySoft
                              : theme.surfaceMuted,
                            borderColor: isCropped
                              ? theme.primary
                              : theme.border,
                          },
                        ]}>
                        <Icon
                          name="crop"
                          size={14}
                          color={
                            isCropped ? theme.primary : theme.textPrimary
                          }
                        />
                        <Text
                          style={[
                            styles.miniBtnText,
                            {
                              color: isCropped
                                ? theme.primary
                                : theme.textPrimary,
                            },
                          ]}>
                          Crop
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => rotatePage(page.id)}
                        style={[
                          styles.miniBtn,
                          {
                            backgroundColor: theme.surfaceMuted,
                            borderColor: theme.border,
                          },
                        ]}>
                        <Icon
                          name="rotate-right"
                          size={14}
                          color={theme.textPrimary}
                        />
                        <Text
                          style={[
                            styles.miniBtnText,
                            {color: theme.textPrimary},
                          ]}>
                          Rotate
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => movePage(index, -1)}
                        disabled={index === 0}
                        style={[
                          styles.miniIconBtn,
                          {opacity: index === 0 ? 0.3 : 1},
                        ]}>
                        <Icon
                          name="arrow-up"
                          size={16}
                          color={theme.textSecondary}
                        />
                      </Pressable>

                      <Pressable
                        onPress={() => movePage(index, 1)}
                        disabled={index === pages.length - 1}
                        style={[
                          styles.miniIconBtn,
                          {opacity: index === pages.length - 1 ? 0.3 : 1},
                        ]}>
                        <Icon
                          name="arrow-down"
                          size={16}
                          color={theme.textSecondary}
                        />
                      </Pressable>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => removePage(page.id)}
                    hitSlop={8}
                    style={styles.removePageBtn}>
                    <Icon
                      name="close"
                      size={18}
                      color={theme.textMuted}
                    />
                  </Pressable>
                </View>
              );
            })}

            <Pressable
              onPress={handleGeneratePdf}
              disabled={generating}
              style={({pressed}) => [
                styles.generateBtn,
                {
                  backgroundColor: theme.ink,
                  opacity: generating ? 0.65 : pressed ? 0.85 : 1,
                },
              ]}>
              {generating ? (
                <ActivityIndicator
                  size="small"
                  color={theme.isDark ? '#111111' : '#FFFFFF'}
                />
              ) : (
                <Icon
                  name="file-pdf-box"
                  size={19}
                  color={theme.isDark ? '#111111' : '#FFFFFF'}
                />
              )}
              <Text
                style={[
                  styles.generateBtnText,
                  {color: theme.isDark ? '#111111' : '#FFFFFF'},
                ]}>
                {generating ? 'Creating PDF...' : 'Generate PDF'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Saved PDFs */}
        <View style={styles.savedSection}>
          <SectionHeader title="Saved PDFs" subtitle="Saved in Others" />

          {savedScans.length === 0 ? (
            <EmptyState
              icon="scanner"
              title="No scans yet."
              description="Saved in Others"
            />
          ) : (
            savedScans.map(pdf => (
              <SavedPdfCard
                key={pdf.id}
                title={pdf.title}
                meta={`${formatDateKeyFriendly(pdf.dateKey)} • ${formatFileSize(
                  pdf.fileSize,
                )}`}
                onOpen={() =>
                  navigation.navigate('PdfViewer', {
                    filePath: pdf.filePath,
                    title: pdf.title,
                  })
                }
                onShare={() =>
                  sharePdfFile(pdf.filePath, pdf.title).catch(() => {})
                }
                onDelete={() => handleDeleteSavedScan(pdf)}
              />
            ))
          )}
        </View>
      </ScrollView>

      {/* Interactive Crop Modal */}
      <Modal
        visible={Boolean(croppingPage)}
        animationType="slide"
        onRequestClose={() => setCroppingPage(null)}>
        <SafeAreaView style={styles.cropContainer}>
          <View style={styles.cropTopBar}>
            <Pressable
              onPress={() => setCroppingPage(null)}
              style={styles.cropHeaderBtn}>
              <Text style={styles.cropCancelText}>Cancel</Text>
            </Pressable>
            <Text style={styles.cropTitle}>Crop Page</Text>
            <Pressable onPress={applyCrop} style={styles.cropHeaderBtn}>
              <Text style={styles.cropDoneText}>Apply</Text>
            </Pressable>
          </View>

          {croppingPage && (
            <View style={styles.cropPreviewArea}>
              <View style={styles.cropFrameContainer}>
                <Image
                  source={{uri: croppingPage.uri}}
                  style={styles.cropImage}
                  resizeMode="contain"
                />
                {/* Darkened crop masks showing exact trimmed margins */}
                <View
                  pointerEvents="none"
                  style={[
                    styles.cropMaskTop,
                    {height: `${cropDraft.top * 100}%`},
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.cropMaskBottom,
                    {height: `${cropDraft.bottom * 100}%`},
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.cropMaskLeft,
                    {
                      top: `${cropDraft.top * 100}%`,
                      bottom: `${cropDraft.bottom * 100}%`,
                      width: `${cropDraft.left * 100}%`,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.cropMaskRight,
                    {
                      top: `${cropDraft.top * 100}%`,
                      bottom: `${cropDraft.bottom * 100}%`,
                      width: `${cropDraft.right * 100}%`,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.cropBorderBox,
                    {
                      top: `${cropDraft.top * 100}%`,
                      bottom: `${cropDraft.bottom * 100}%`,
                      left: `${cropDraft.left * 100}%`,
                      right: `${cropDraft.right * 100}%`,
                    },
                  ]}
                />
              </View>
            </View>
          )}

          {/* Presets & Edge Margin Controls */}
          <View style={styles.cropControlsPanel}>
            <View style={styles.presetRow}>
              <Pressable
                onPress={() => setCropDraft({...ZERO_CROP})}
                style={styles.presetChip}>
                <Text style={styles.presetChipText}>Full Page</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  setCropDraft({top: 0.08, bottom: 0.08, left: 0.08, right: 0.08})
                }
                style={styles.presetChip}>
                <Text style={styles.presetChipText}>Trim 8%</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  setCropDraft({top: 0.16, bottom: 0.16, left: 0.12, right: 0.12})
                }
                style={styles.presetChip}>
                <Text style={styles.presetChipText}>Tight Crop</Text>
              </Pressable>
            </View>

            <View style={styles.edgeGrid}>
              {(
                [
                  ['top', 'Top'],
                  ['bottom', 'Bottom'],
                  ['left', 'Left'],
                  ['right', 'Right'],
                ] as Array<[keyof PageCrop, string]>
              ).map(([edge, label]) => (
                <View key={edge} style={styles.edgeItem}>
                  <Text style={styles.edgeLabel}>
                    {label}: {Math.round(cropDraft[edge] * 100)}%
                  </Text>
                  <View style={styles.edgeStepper}>
                    <Pressable
                      onPress={() => adjustEdge(edge, -0.04)}
                      style={styles.stepBtn}>
                      <Icon name="minus" size={16} color="#FFFFFF" />
                    </Pressable>
                    <Pressable
                      onPress={() => adjustEdge(edge, 0.04)}
                      style={styles.stepBtn}>
                      <Icon name="plus" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 16,
    paddingBottom: 40,
  },
  captureRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 22,
  },
  captureBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.button,
    borderWidth: 1,
  },
  captureBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  queueSection: {
    marginBottom: 28,
  },
  titleInput: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  pageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginBottom: 10,
  },
  pageThumbWrap: {
    width: 58,
    height: 74,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#F0F0F0',
    marginRight: 12,
  },
  pageThumb: {
    width: '100%',
    height: '100%',
  },
  pageInfo: {
    flex: 1,
  },
  pageLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  pageStatus: {
    fontSize: 12,
    marginTop: 2,
  },
  pageControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  miniBtnText: {
    fontSize: 12,
    fontWeight: '500',
  },
  miniIconBtn: {
    padding: 4,
  },
  removePageBtn: {
    padding: 6,
    alignSelf: 'flex-start',
  },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.button,
    paddingVertical: 14,
    marginTop: 6,
  },
  generateBtnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  savedSection: {
    marginTop: 4,
  },
  cropContainer: {
    flex: 1,
    backgroundColor: '#0E0E0E',
  },
  cropTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#242424',
  },
  cropHeaderBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  cropTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  cropCancelText: {
    color: '#A3A3A3',
    fontSize: 15,
  },
  cropDoneText: {
    color: '#5278E8',
    fontSize: 15,
    fontWeight: '600',
  },
  cropPreviewArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  cropFrameContainer: {
    width: 280,
    height: 380,
    position: 'relative',
    backgroundColor: '#171717',
    overflow: 'hidden',
  },
  cropImage: {
    width: '100%',
    height: '100%',
  },
  cropMaskTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  cropMaskBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  cropMaskLeft: {
    position: 'absolute',
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  cropMaskRight: {
    position: 'absolute',
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.58)',
  },
  cropBorderBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  cropControlsPanel: {
    backgroundColor: '#171717',
    borderTopWidth: 1,
    borderTopColor: '#242424',
    padding: 16,
    paddingBottom: 24,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#242424',
    alignItems: 'center',
  },
  presetChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  edgeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  edgeItem: {
    width: '48%',
    backgroundColor: '#242424',
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  edgeLabel: {
    color: '#E5E5E5',
    fontSize: 12,
    fontWeight: '500',
  },
  edgeStepper: {
    flexDirection: 'row',
    gap: 6,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: '#333333',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
