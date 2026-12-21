// Reads a picked export file as text (web: the browser's File).
import type { DocumentPickerAsset } from 'expo-document-picker';

export async function readPickedFile(asset: DocumentPickerAsset): Promise<string> {
  if (asset.file) return await asset.file.text();
  return await (await fetch(asset.uri)).text();
}
