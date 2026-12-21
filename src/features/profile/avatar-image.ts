// Choosing a profile photo: the system photo picker, then a centered square crop and a resize
// to AVATAR_SIZE, on the device. The picker's own crop is square on iOS and Android but missing
// on web, so the crop here makes every platform the same. Only photos are offered; the system
// picker needs no photo-library permission.
//
// JPEG has no transparency (encoders turn it black), so an image that may be transparent is
// drawn on PHOTO_BACKDROP first on web (the only platform that can), and saved as WebP on native,
// where Avatar shows it on the same color.
import { AVATAR_SIZE, type AvatarFormat } from '@shared/schemas/profile';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { base64ToArrayBuffer } from '@/lib/base64';
import { PHOTO_BACKDROP } from '@/theme';

export type AvatarImage = { bytes: ArrayBuffer; format: AvatarFormat };

const MAY_BE_TRANSPARENT = /png|webp|gif/i;

// null when the person cancels.
export async function pickAvatarImage(): Promise<AvatarImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;

  const side = Math.min(asset.width, asset.height);
  let context = ImageManipulator.manipulate(asset.uri);
  if (asset.width !== asset.height) {
    context = context.crop({
      originX: Math.floor((asset.width - side) / 2),
      originY: Math.floor((asset.height - side) / 2),
      width: side,
      height: side,
    });
  }
  const out = Math.min(side, AVATAR_SIZE);
  if (side > AVATAR_SIZE) context = context.resize({ width: out, height: out });
  const transparent = MAY_BE_TRANSPARENT.test(asset.mimeType ?? asset.uri);
  if (transparent && Platform.OS === 'web') {
    context = context.extent({ backgroundColor: PHOTO_BACKDROP, width: out, height: out });
  }
  const format: AvatarFormat = transparent && Platform.OS !== 'web' ? 'webp' : 'jpeg';
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    format: format === 'webp' ? SaveFormat.WEBP : SaveFormat.JPEG,
    compress: 0.82,
    base64: true,
  });
  if (!saved.base64) throw new Error('The photo could not be encoded.');
  return { bytes: base64ToArrayBuffer(saved.base64), format };
}
