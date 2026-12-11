import React, {useLayoutEffect, useState} from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Pdf from 'react-native-pdf';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAppTheme} from '../context/ThemeContext';
import {sharePdfFile} from '../services/masterPdfGenerator';
import {RootStackParamList} from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'PdfViewer'>;

export const PdfViewerScreen: React.FC<Props> = ({route, navigation}) => {
  const {filePath, title} = route.params;
  const theme = useAppTheme();
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  const uri = filePath.startsWith('file://') ? filePath : `file://${filePath}`;

  useLayoutEffect(() => {
    navigation.setOptions({
      title,
      headerRight: () => (
        <Pressable
          onPress={() =>
            sharePdfFile(filePath, title).catch(err =>
              Alert.alert(
                'Share Failed',
                err?.message || 'Could not share this PDF.',
              ),
            )
          }
          hitSlop={10}
          style={styles.shareHeaderBtn}>
          <Icon
            name="share-variant-outline"
            size={20}
            color={theme.textPrimary}
          />
        </Pressable>
      ),
    });
  }, [navigation, filePath, title, theme.textPrimary]);

  return (
    <View style={[styles.container, {backgroundColor: theme.secondaryBackground}]}>
      <Pdf
        source={{uri, cache: true}}
        style={styles.pdf}
        trustAllCerts={false}
        onLoadComplete={numberOfPages => setTotalPages(numberOfPages)}
        onPageChanged={page => setCurrentPage(page)}
        onError={() =>
          Alert.alert(
            'Unable to Open PDF',
            'This PDF file may have been moved or corrupted.',
          )
        }
      />

      {totalPages > 0 && (
        <View
          style={[
            styles.pageBadge,
            {backgroundColor: theme.ink},
          ]}>
          <Text
            style={[
              styles.pageBadgeText,
              {color: theme.isDark ? '#111111' : '#FFFFFF'},
            ]}>
            {currentPage} / {totalPages}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  pdf: {
    flex: 1,
    width: '100%',
  },
  shareHeaderBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  pageBadge: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
  },
  pageBadgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
