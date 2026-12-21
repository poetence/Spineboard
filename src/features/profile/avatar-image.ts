// Choosing a profile photo: the system photo picker, then a centered square crop and a resize
// to AVATAR_SIZE as a JPEG, on the device. The picker's own crop is square on iOS and Android
// but missing on web, so the crop here makes every platform the same. Only photos are offered;
// the system picker needs no photo-library permission.
import { AVATAR_SIZE } from '@shared/schemas/profile';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { base64ToArrayBuffer } from '@/lib/base64';

// null when the person cancels.
export async function pickAvatarImage(): Promise<ArrayBuffer | null> {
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
  if (side > AVATAR_SIZE) context = context.resize({ width: AVATAR_SIZE, height: AVATAR_SIZE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!saved.base64) throw new Error('The photo could not be encoded.');
  return base64ToArrayBuffer(saved.base64);
}
