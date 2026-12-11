import React, {useCallback, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {RADIUS, SPACING} from '../constants/colors';
import {useAppTheme} from '../context/ThemeContext';
import {getCamScannerPdfs} from '../services/documentScannerService';
import {RootStackParamList} from '../types/navigation';

export const ToolsScreen: React.FC = () => {
  const theme = useAppTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [scanCount, setScanCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      getCamScannerPdfs()
        .then(list => setScanCount(list.length))
        .catch(() => {});
    }, []),
  );

  return (
    <ScrollView
      style={[styles.container, {backgroundColor: theme.background}]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={[styles.title, {color: theme.textPrimary}]}>Tools</Text>
      </View>

      {/* Scan */}
      <Pressable
        onPress={() => navigation.navigate('DocumentScanner')}
        style={({pressed}) => [
          styles.toolCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: pressed ? 0.78 : 1,
          },
        ]}>
        <View
          style={[styles.toolIconBox, {backgroundColor: theme.tealSoft}]}>
          <Icon name="scanner" size={24} color={theme.teal} />
        </View>
        <View style={styles.toolBody}>
          <Text style={[styles.toolTitle, {color: theme.textPrimary}]}>
            Scan
          </Text>
          <Text style={[styles.toolMeta, {color: theme.textSecondary}]}>
            {scanCount} {scanCount === 1 ? 'PDF' : 'PDFs'} • Saved in Others
          </Text>
        </View>
        <Icon name="chevron-right" size={20} color={theme.textMuted} />
      </Pressable>

      {/* Unit Converter */}
      <Pressable
        onPress={() => navigation.navigate('UnitConverter')}
        style={({pressed}) => [
          styles.toolCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: pressed ? 0.78 : 1,
          },
        ]}>
        <View
          style={[styles.toolIconBox, {backgroundColor: theme.primarySoft}]}>
          <Icon name="swap-horizontal" size={24} color={theme.primary} />
        </View>
        <View style={styles.toolBody}>
          <Text style={[styles.toolTitle, {color: theme.textPrimary}]}>
            Unit Converter
          </Text>
          <Text style={[styles.toolMeta, {color: theme.textSecondary}]}>
            Length, mass, pressure, energy, temperature, angle & data
          </Text>
        </View>
        <Icon name="chevron-right" size={20} color={theme.textMuted} />
      </Pressable>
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
    paddingBottom: 36,
  },
  header: {
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 4,
  },
  toolCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.card,
    padding: 16,
    marginBottom: 12,
  },
  toolIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  toolBody: {
    flex: 1,
    marginRight: 8,
  },
  toolTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  folderPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  folderPillText: {
    fontSize: 11,
    fontWeight: '500',
  },
  toolDesc: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  toolMeta: {
    fontSize: 12,
    marginTop: 6,
  },
});
