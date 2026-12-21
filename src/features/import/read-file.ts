// Reads a picked export file as text. Web hands us the browser's File; on Android and iOS the
// picker gives a file:// URI in a cache folder, which fetch reads (Expo Go's file-system API
// refuses that folder, and fetch works the same in Expo Go and in a build).
import type { DocumentPickerAsset } from 'expo-document-picker';

export async function readPickedFile(asset: DocumentPickerAsset): Promise<string> {
  if (asset.file) return await asset.file.text();
  const response = await fetch(asset.uri);
  return await response.text();
}
