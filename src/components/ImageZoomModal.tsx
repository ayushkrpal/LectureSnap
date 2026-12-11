import React, {useEffect, useState} from 'react';
import {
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
import Share from 'react-native-share';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {CourseResource} from '../types/models';

interface Props {
  resource: CourseResource | null;
  onClose: () => void;
  onSaveMetadata: (resourceId: number, title: string, caption: string) => void;
}

export const ImageZoomModal: React.FC<Props> = ({
  resource,
  onClose,
  onSaveMetadata,
}) => {
  const [scale, setScale] = useState(1);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (resource) {
      setTitle(resource.title);
      setCaption(resource.caption);
      setScale(1);
      setEditing(false);
    }
  }, [resource]);

  if (!resource) {
    return null;
  }

  const imgUri = resource.filePath.startsWith('file://')
    ? resource.filePath
    : `file://${resource.filePath}`;

  const handleSave = () => {
    onSaveMetadata(resource.id, title || resource.title, caption);
    setEditing(false);
  };

  const handleShare = async () => {
    try {
      await Share.open({
        title: title || resource.title,
        url: imgUri,
        type: 'image/jpeg',
        failOnCancel: false,
      });
    } catch (err: any) {
      Alert.alert('Share Failed', err?.message || 'Could not share this photo.');
    }
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={10} style={styles.iconBtn}>
            <Icon name="close" size={22} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.titleText} numberOfLines={1}>
            {title || resource.title}
          </Text>
          <View style={styles.zoomControls}>
            <Pressable
              onPress={() =>
                setScale(s => Math.max(1, Number((s - 0.5).toFixed(1))))
              }
              style={styles.iconBtn}>
              <Icon name="magnify-minus-outline" size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() =>
                setScale(s => Math.min(3, Number((s + 0.5).toFixed(1))))
              }
              style={styles.iconBtn}>
              <Icon name="magnify-plus-outline" size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={handleShare} style={styles.iconBtn}>
              <Icon name="share-variant-outline" size={20} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => setEditing(e => !e)}
              style={styles.iconBtn}>
              <Icon
                name={editing ? 'check' : 'pencil-outline'}
                size={20}
                color="#FFFFFF"
              />
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.viewerScroll}
          contentContainerStyle={styles.viewerContent}
          maximumZoomScale={3}
          minimumZoomScale={1}
          horizontal={scale > 1}>
          <Image
            source={{uri: imgUri}}
            style={[
              styles.image,
              {
                transform: [{scale}],
              },
            ]}
            resizeMode="contain"
          />
        </ScrollView>

        {editing ? (
          <View style={styles.editorBox}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Photo title"
              placeholderTextColor="#777777"
              style={styles.input}
            />
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a short note or caption..."
              placeholderTextColor="#777777"
              style={styles.input}
              multiline
            />
            <Pressable onPress={handleSave} style={styles.saveBtn}>
              <Text style={styles.saveBtnText}>Save Note</Text>
            </Pressable>
          </View>
        ) : caption ? (
          <View style={styles.captionBar}>
            <Text style={styles.captionText}>{caption}</Text>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0D0D',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  titleText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
    marginHorizontal: 8,
  },
  zoomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconBtn: {
    padding: 7,
  },
  viewerScroll: {
    flex: 1,
  },
  viewerContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 360,
    height: 540,
  },
  captionBar: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  captionText: {
    color: '#E5E5E5',
    fontSize: 14,
    lineHeight: 20,
  },
  editorBox: {
    padding: 16,
    backgroundColor: '#171717',
    borderTopWidth: 1,
    borderTopColor: '#2A2A2A',
    gap: 10,
  },
  input: {
    backgroundColor: '#242424',
    color: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#111111',
    fontSize: 14,
    fontWeight: '600',
  },
});
