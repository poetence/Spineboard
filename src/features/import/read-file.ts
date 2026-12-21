// Reads a picked export file as text (native: from the picker's cache copy).
import type { DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';

export async function readPickedFile(asset: DocumentPickerAsset): Promise<string> {
  return await new File(asset.uri).text();
}
