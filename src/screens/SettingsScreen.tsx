import React, {useCallback, useState} from 'react';
import {
  Alert,
  LayoutAnimation,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme, useThemeControls} from '../context/ThemeContext';
import {
  getOrInitSemesterStartDate,
  getSetting,
  setSetting,
} from '../db/database';
import {RootStackParamList} from '../types/navigation';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ProviderId = 'gemini' | 'groq';

export const SettingsScreen: React.FC = () => {
  const theme = useAppTheme();
  const {isDark, setDarkMode} = useThemeControls();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const [apiKey, setApiKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [expandedProvider, setExpandedProvider] = useState<ProviderId | null>(
    null,
  );
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);

  const [rollNumber, setRollNumber] = useState('24MI3FP34');
  const [semesterStart, setSemesterStart] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([
        getSetting('gemini_api_key'),
        getSetting('groq_api_key'),
        getSetting('roll_number'),
        getOrInitSemesterStartDate(),
      ]).then(([keyVal, groqVal, rollVal, startVal]) => {
        if (active) {
          setApiKey(keyVal ?? '');
          setGroqKey(groqVal ?? '');
          setRollNumber(rollVal ?? '24MI3FP34');
          setSemesterStart(startVal);
        }
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const flashNotice = (label: string) => {
    setSavedNotice(label);
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const toggleProvider = (id: ProviderId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedProvider(prev => (prev === id ? null : id));
  };

  const handleSaveProvider = async (id: ProviderId) => {
    if (id === 'gemini') {
      await setSetting('gemini_api_key', apiKey.trim());
      flashNotice('Gemini key saved');
    } else {
      await setSetting('groq_api_key', groqKey.trim());
      flashNotice('Groq key saved');
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedProvider(null);
  };

  const handleSaveProfile = async () => {
    const trimmedDate = semesterStart.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      Alert.alert(
        'Invalid Date Format',
        'Please enter the semester start date in YYYY-MM-DD format (for example, 2026-01-01).',
      );
      return;
    }

    await setSetting('roll_number', rollNumber.trim() || '24MI3FP34');
    await setSetting('semester_start_date', trimmedDate);
    flashNotice('Profile saved');
  };

  const geminiConnected = apiKey.trim().length > 0;
  const groqConnected = groqKey.trim().length > 0;

  return (
    <ScrollView
      style={[styles.container, {backgroundColor: theme.background}]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.heading, {color: theme.textPrimary}]}>
            Settings
          </Text>
          <Text style={[styles.subheading, {color: theme.textSecondary}]}>
            Profile, AI providers and semester preferences.
          </Text>
        </View>
        {savedNotice ? (
          <View
            style={[
              styles.toastBadge,
              {backgroundColor: theme.successSoft},
            ]}>
            <Icon name="check" size={14} color={theme.success} />
            <Text style={[styles.toastText, {color: theme.success}]}>
              {savedNotice}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Appearance */}
      <Text style={[styles.groupLabel, {color: theme.textMuted}]}>
        Appearance
      </Text>
      <View
        style={[
          styles.groupCard,
          {backgroundColor: theme.surface, borderColor: theme.border},
        ]}>
        <View style={styles.rowItem}>
          <Icon
            name={isDark ? 'weather-night' : 'white-balance-sunny'}
            size={20}
            color={theme.textPrimary}
          />
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, {color: theme.textPrimary}]}>
              Dark Mode
            </Text>
            <Text style={[styles.rowSub, {color: theme.textSecondary}]}>
              {isDark ? 'Dark monochrome theme active' : 'Light monochrome theme active'}
            </Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={val => setDarkMode(val)}
            trackColor={{false: theme.border, true: theme.primary}}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* AI Providers Accordion Card */}
      <Text style={[styles.groupLabel, {color: theme.textMuted}]}>
        AI Providers
      </Text>
      <View
        style={[
          styles.groupCard,
          {backgroundColor: theme.surface, borderColor: theme.border},
        ]}>
        {/* Gemini Accordion Row */}
        <Pressable
          onPress={() => toggleProvider('gemini')}
          style={({pressed}) => [
            styles.accordionHeader,
            {opacity: pressed ? 0.72 : 1},
          ]}>
          <View
            style={[
              styles.providerIconBox,
              {backgroundColor: theme.primarySoft},
            ]}>
            <Icon name="auto-fix" size={18} color={theme.primary} />
          </View>
          <View style={styles.providerMeta}>
            <View style={styles.providerTitleRow}>
              <Text style={[styles.providerName, {color: theme.textPrimary}]}>
                Gemini
              </Text>
              <Text style={[styles.providerRole, {color: theme.textMuted}]}>
                Primary
              </Text>
            </View>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: geminiConnected
                      ? theme.success
                      : theme.textMuted,
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color: geminiConnected
                      ? theme.success
                      : theme.textSecondary,
                  },
                ]}>
                {geminiConnected ? 'Connected' : 'Not set'}
              </Text>
            </View>
          </View>
          <Icon
            name={
              expandedProvider === 'gemini' ? 'chevron-up' : 'chevron-down'
            }
            size={20}
            color={theme.textMuted}
          />
        </Pressable>

        {expandedProvider === 'gemini' && (
          <View
            style={[
              styles.accordionBody,
              {
                backgroundColor: theme.secondaryBackground,
                borderTopColor: theme.border,
              },
            ]}>
            <Text style={[styles.fieldHint, {color: theme.textSecondary}]}>
              Used first for timetable extraction and daily summary PDFs.
            </Text>
            <View
              style={[
                styles.secretInputWrap,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <TextInput
                value={apiKey}
                onChangeText={setApiKey}
                placeholder="Paste your Gemini API key"
                placeholderTextColor={theme.textMuted}
                secureTextEntry={!showGeminiKey}
                autoCapitalize="none"
                style={[styles.secretInput, {color: theme.textPrimary}]}
              />
              <Pressable
                onPress={() => setShowGeminiKey(v => !v)}
                hitSlop={8}
                style={styles.eyeBtn}>
                <Icon
                  name={showGeminiKey ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={theme.textSecondary}
                />
              </Pressable>
            </View>
            <Pressable
              onPress={() => handleSaveProvider('gemini')}
              style={({pressed}) => [
                styles.inlineSaveBtn,
                {backgroundColor: theme.ink, opacity: pressed ? 0.85 : 1},
              ]}>
              <Text
                style={[
                  styles.inlineSaveText,
                  {color: theme.isDark ? '#111111' : '#FFFFFF'},
                ]}>
                Save Gemini Key
              </Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.divider, {backgroundColor: theme.border}]} />

        {/* Groq Accordion Row */}
        <Pressable
          onPress={() => toggleProvider('groq')}
          style={({pressed}) => [
            styles.accordionHeader,
            {opacity: pressed ? 0.72 : 1},
          ]}>
          <View
            style={[
              styles.providerIconBox,
              {backgroundColor: theme.purpleSoft},
            ]}>
            <Icon name="lightning-bolt-outline" size={19} color={theme.purple} />
          </View>
          <View style={styles.providerMeta}>
            <View style={styles.providerTitleRow}>
              <Text style={[styles.providerName, {color: theme.textPrimary}]}>
                Groq
              </Text>
              <Text style={[styles.providerRole, {color: theme.textMuted}]}>
                Automatic fallback
              </Text>
            </View>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: groqConnected
                      ? theme.success
                      : theme.textMuted,
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color: groqConnected
                      ? theme.success
                      : theme.textSecondary,
                  },
                ]}>
                {groqConnected ? 'Backup ready' : 'Not set'}
              </Text>
            </View>
          </View>
          <Icon
            name={expandedProvider === 'groq' ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={theme.textMuted}
          />
        </Pressable>

        {expandedProvider === 'groq' && (
          <View
            style={[
              styles.accordionBody,
              {
                backgroundColor: theme.secondaryBackground,
                borderTopColor: theme.border,
              },
            ]}>
            <Text style={[styles.fieldHint, {color: theme.textSecondary}]}>
              Automatically takes over if Gemini is busy or unavailable.
            </Text>
            <View
              style={[
                styles.secretInputWrap,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                },
              ]}>
              <TextInput
                value={groqKey}
                onChangeText={setGroqKey}
                placeholder="Paste your Groq API key"
                placeholderTextColor={theme.textMuted}
                secureTextEntry={!showGroqKey}
                autoCapitalize="none"
                style={[styles.secretInput, {color: theme.textPrimary}]}
              />
              <Pressable
                onPress={() => setShowGroqKey(v => !v)}
                hitSlop={8}
                style={styles.eyeBtn}>
                <Icon
                  name={showGroqKey ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={theme.textSecondary}
                />
              </Pressable>
            </View>
            <Pressable
              onPress={() => handleSaveProvider('groq')}
              style={({pressed}) => [
                styles.inlineSaveBtn,
                {backgroundColor: theme.ink, opacity: pressed ? 0.85 : 1},
              ]}>
              <Text
                style={[
                  styles.inlineSaveText,
                  {color: theme.isDark ? '#111111' : '#FFFFFF'},
                ]}>
                Save Groq Key
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Profile Group */}
      <Text style={[styles.groupLabel, {color: theme.textMuted}]}>Profile</Text>
      <View
        style={[
          styles.groupCard,
          {backgroundColor: theme.surface, borderColor: theme.border},
        ]}>
        <View style={styles.fieldBlock}>
          <Text style={[styles.fieldLabel, {color: theme.textPrimary}]}>
            Student Roll Number
          </Text>
          <TextInput
            value={rollNumber}
            onChangeText={setRollNumber}
            placeholder="24MI3FP34"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="characters"
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />
        </View>

        <View style={[styles.divider, {backgroundColor: theme.border}]} />

        <View style={styles.fieldBlock}>
          <Text style={[styles.fieldLabel, {color: theme.textPrimary}]}>
            Semester Start Date
          </Text>
          <Text style={[styles.fieldHint, {color: theme.textSecondary}]}>
            Anchors Week 1 folders and attendance tracking (YYYY-MM-DD).
          </Text>
          <TextInput
            value={semesterStart}
            onChangeText={setSemesterStart}
            placeholder="2026-01-01"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />
        </View>

        <View style={[styles.divider, {backgroundColor: theme.border}]} />

        <Pressable
          onPress={handleSaveProfile}
          style={({pressed}) => [
            styles.profileSaveRow,
            {opacity: pressed ? 0.72 : 1},
          ]}>
          <Text style={[styles.profileSaveText, {color: theme.primary}]}>
            Save Profile Changes
          </Text>
        </Pressable>
      </View>

      {/* Schedule Action */}
      <Text style={[styles.groupLabel, {color: theme.textMuted}]}>
        Schedule
      </Text>
      <View
        style={[
          styles.groupCard,
          {backgroundColor: theme.surface, borderColor: theme.border},
        ]}>
        <Pressable
          onPress={() => navigation.navigate('UploadRoutine')}
          style={({pressed}) => [
            styles.rowItem,
            {opacity: pressed ? 0.72 : 1},
          ]}>
          <Icon
            name="calendar-refresh-outline"
            size={20}
            color={theme.textPrimary}
          />
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, {color: theme.textPrimary}]}>
              Upload or Update Weekly Routine
            </Text>
            <Text style={[styles.rowSub, {color: theme.textSecondary}]}>
              Parse a timetable image into course folders
            </Text>
          </View>
          <Icon name="chevron-right" size={18} color={theme.textMuted} />
        </Pressable>
      </View>

      {/* App Information */}
      <Text style={[styles.groupLabel, {color: theme.textMuted}]}>
        App Information
      </Text>
      <View
        style={[
          styles.groupCard,
          {backgroundColor: theme.surface, borderColor: theme.border},
        ]}>
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, {color: theme.textSecondary}]}>
            Application
          </Text>
          <Text style={[styles.infoVal, {color: theme.textPrimary}]}>
            LectureSnap
          </Text>
        </View>
        <View style={[styles.divider, {backgroundColor: theme.border}]} />
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, {color: theme.textSecondary}]}>
            Version
          </Text>
          <Text style={[styles.infoVal, {color: theme.textPrimary}]}>
            1.0.0
          </Text>
        </View>
        <View style={[styles.divider, {backgroundColor: theme.border}]} />
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, {color: theme.textSecondary}]}>
            Storage
          </Text>
          <Text style={[styles.infoVal, {color: theme.textPrimary}]}>
            On-device SQLite vault
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.screen,
    paddingTop: 18,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  heading: {
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  subheading: {
    fontSize: 13,
    marginTop: 3,
  },
  toastBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    marginTop: 6,
  },
  toastText: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 8,
    marginTop: 4,
  },
  groupCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginBottom: 20,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  providerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  providerMeta: {
    flex: 1,
  },
  providerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  providerName: {
    fontSize: 15,
    fontWeight: '600',
  },
  providerRole: {
    fontSize: 12,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  accordionBody: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  fieldBlock: {
    padding: 16,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 6,
  },
  fieldHint: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  secretInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingLeft: 12,
    paddingRight: 4,
    marginBottom: 10,
  },
  secretInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
  },
  eyeBtn: {
    padding: 8,
  },
  inlineSaveBtn: {
    borderRadius: RADIUS.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  inlineSaveText: {
    fontSize: 13,
    fontWeight: '600',
  },
  profileSaveRow: {
    paddingVertical: 13,
    alignItems: 'center',
  },
  profileSaveText: {
    fontSize: 14,
    fontWeight: '600',
  },
  divider: {
    height: 1,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  infoKey: {
    fontSize: 14,
  },
  infoVal: {
    fontSize: 14,
    fontWeight: '500',
  },
});
