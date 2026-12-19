import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { usePhotoFilesRevision } from './photoFilesRevision';
import { centredCrop, COVER_ASPECT, cropLayout, fitCrop, isValidCrop, type Crop } from './crop';

type Props = {
  uri: string;
  /** Shown when `uri` cannot be loaded (e.g. a list thumbnail whose file is gone). */
  fallbackUri?: string;
  /** Pixel size of the stored photo; without it the photo is simply centred. */
  size: { width: number | null; height: number | null };
  crop: Crop | null;
  /** Shape of the box (width / height). */
  aspect: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Draws a photo with its non-destructive crop. The crop is made for the 4:3 cover;
 * other shapes (square thumbnails) use its centre.
 */
export function CroppedImage({ uri, fallbackUri, size, crop, aspect, style, testID }: Props) {
  const [boxWidth, setBoxWidth] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const shown = failed === uri && fallbackUri ? fallbackUri : uri;
  const onError = fallbackUri && failed !== uri ? () => setFailed(uri) : undefined;
  // A new key loads the image again when its file may have changed under the same path.
  const filesRevision = usePhotoFilesRevision();
  const { width, height } = size;

  if (!width || !height) {
    return (
      <View testID={testID} style={[{ aspectRatio: aspect }, styles.clip, style]}>
        <Image
          key={filesRevision}
          source={{ uri: shown }}
          onError={onError}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      </View>
    );
  }

  const image = { width, height };
  const base = isValidCrop(crop) ? crop : centredCrop(image, COVER_ASPECT);
  const visible = fitCrop(base, image, aspect);
  const box = { width: boxWidth, height: boxWidth / aspect };
  const layout = boxWidth > 0 ? cropLayout(visible, box) : null;

  return (
    <View
      testID={testID}
      style={[{ aspectRatio: aspect }, styles.clip, style]}
      onLayout={(event) => setBoxWidth(event.nativeEvent.layout.width)}
    >
      {layout ? (
        <Image
          key={filesRevision}
          source={{ uri: shown }}
          onError={onError}
          contentFit="fill"
          style={{
            position: 'absolute',
            width: layout.width,
            height: layout.height,
            left: layout.left,
            top: layout.top,
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
