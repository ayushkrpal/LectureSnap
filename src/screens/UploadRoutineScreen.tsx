import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppTheme} from '../context/ThemeContext';
import {getSetting} from '../db/database';
import {extractTimetableFromImage} from '../services/geminiRoutineService';
import {RootStackParamList} from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'UploadRoutine'>;

export const UploadRoutineScreen: React.FC<Props> = ({navigation}) => {
  const theme = useAppTheme();
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [base64Data, setBase64Data] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [extracting, setExtracting] = useState(false);

  const handlePickFromGallery = async () => {
    const res = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      quality: 1,
      selectionLimit: 1,
    });
    const asset = res.assets?.[0];
    if (asset?.uri && asset.base64) {
      setPreviewUri(asset.uri);
      setBase64Data(asset.base64);
      setMimeType(asset.type || 'image/jpeg');
    }
  };

  const handleTakePhoto = async () => {
    const res = await launchCamera({
      mediaType: 'photo',
      includeBase64: true,
      quality: 1,
      saveToPhotos: false,
    });
    const asset = res.assets?.[0];
    if (asset?.uri && asset.base64) {
      setPreviewUri(asset.uri);
      setBase64Data(asset.base64);
      setMimeType(asset.type || 'image/jpeg');
    }
  };

  const handleExtract = async () => {
    if (!base64Data) {
      Alert.alert(
        'Select a Routine Image',
        'Please pick a screenshot or take a photo of your weekly timetable first.',
      );
      return;
    }

    const geminiKey = (await getSetting('gemini_api_key')) ?? '';
    const groqKey = (await getSetting('groq_api_key')) ?? '';
    if (!geminiKey.trim() && !groqKey.trim()) {
      Alert.alert(
        'API Key Needed',
        'Please add a Gemini or Groq API key in Settings so the app can extract your weekly timetable.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Go to Settings',
            onPress: () =>
              navigation.navigate('MainTabs'),
          },
        ],
      );
      return;
    }

    setExtracting(true);
    try {
      const slots = await extractTimetableFromImage(
        base64Data,
        mimeType,
        {geminiKey, groqKey},
      );
      navigation.replace('ReviewTimetable', {extractedSlots: slots});
    } catch (err: any) {
      Alert.alert(
        'Extraction Failed',
        err?.message || 'Could not extract timetable from this image.',
      );
    } finally {
      setExtracting(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, {backgroundColor: theme.background}]}
      contentContainerStyle={styles.content}>
      <Text style={[styles.heading, {color: theme.textPrimary}]}>
        Upload Your Class Routine
      </Text>
      <Text style={[styles.description, {color: theme.textSecondary}]}>
        Upload a screenshot or clear photo of your weekly timetable. Gemini will
        extract every class slot and automatically create your course folders.
      </Text>

      <View style={styles.pickerRow}>
        <Pressable
          onPress={handlePickFromGallery}
          disabled={extracting}
          style={[
            styles.pickerCard,
            {backgroundColor: theme.surface, borderColor: theme.border},
          ]}>
          <Icon name="image-outline" size={28} color={theme.primary} />
          <Text style={[styles.pickerText, {color: theme.textPrimary}]}>
            Choose from Gallery
          </Text>
        </Pressable>

        <Pressable
          onPress={handleTakePhoto}
          disabled={extracting}
          style={[
            styles.pickerCard,
            {backgroundColor: theme.surface, borderColor: theme.border},
          ]}>
          <Icon name="camera-outline" size={28} color={theme.primary} />
          <Text style={[styles.pickerText, {color: theme.textPrimary}]}>
            Take a Photo
          </Text>
        </Pressable>
      </View>

      {previewUri ? (
        <View
          style={[
            styles.previewBox,
            {backgroundColor: theme.surface, borderColor: theme.border},
          ]}>
          <Image
            source={{uri: previewUri}}
            style={styles.previewImage}
            resizeMode="contain"
          />
        </View>
      ) : (
        <View
          style={[
            styles.placeholderBox,
            {backgroundColor: theme.surfaceMuted, borderColor: theme.border},
          ]}>
          <Icon name="calendar-clock-outline" size={44} color={theme.textMuted} />
          <Text style={[styles.placeholderText, {color: theme.textMuted}]}>
            No routine image selected yet
          </Text>
        </View>
      )}

      <Pressable
        onPress={handleExtract}
        disabled={extracting || !base64Data}
        style={[
          styles.primaryBtn,
          {
            backgroundColor: theme.primary,
            opacity: extracting || !base64Data ? 0.55 : 1,
          },
        ]}>
        {extracting ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={theme.primaryText} />
            <Text style={[styles.primaryBtnText, {color: theme.primaryText}]}>
              Extracting Weekly Timetable...
            </Text>
          </View>
        ) : (
          <Text style={[styles.primaryBtnText, {color: theme.primaryText}]}>
            Extract Timetable with Gemini
          </Text>
        )}
      </Pressable>

      <Pressable
        onPress={() =>
          navigation.replace('ReviewTimetable', {extractedSlots: []})
        }
        disabled={extracting}
        style={styles.manualBtn}>
        <Text style={[styles.manualBtnText, {color: theme.textSecondary}]}>
          Or enter timetable manually
        </Text>
      </Pressable>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 18,
    paddingBottom: 32,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 18,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  pickerCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 8,
  },
  pickerText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
    height: 260,
    marginBottom: 20,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  placeholderBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 16,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 20,
  },
  placeholderText: {
    fontSize: 14,
  },
  primaryBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  manualBtn: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  manualBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
