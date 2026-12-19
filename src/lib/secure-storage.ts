// Session storage for iOS/Android, backed by the OS keychain/keystore via expo-secure-store.
// Supabase sessions can exceed SecureStore's per-item size limit, so values are split into
// chunks stored under `<key>.0`, `<key>.1`, … with the chunk count under `<key>.n`.
import * as SecureStore from 'expo-secure-store';

const CHUNK_SIZE = 1800;

function countKey(key: string) {
  return `${key}.n`;
}

function chunkKey(key: string, index: number) {
  return `${key}.${index}`;
}

export function splitIntoChunks(value: string, size = CHUNK_SIZE): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += size) chunks.push(value.slice(i, i + size));
  return chunks.length > 0 ? chunks : [''];
}

async function removeItem(key: string): Promise<void> {
  const count = Number((await SecureStore.getItemAsync(countKey(key))) ?? 0);
  await Promise.all(
    Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(chunkKey(key, i))),
  );
  await SecureStore.deleteItemAsync(countKey(key));
}

async function getItem(key: string): Promise<string | null> {
  const raw = await SecureStore.getItemAsync(countKey(key));
  if (raw === null) return null;
  const count = Number(raw);
  const parts = await Promise.all(
    Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(chunkKey(key, i))),
  );
  if (parts.some((p) => p === null)) return null;
  return parts.join('');
}

async function setItem(key: string, value: string): Promise<void> {
  await removeItem(key);
  const chunks = splitIntoChunks(value);
  await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(chunkKey(key, i), chunk)));
  // Written last, so a crash mid-write reads as "no session" rather than a corrupt one.
  await SecureStore.setItemAsync(countKey(key), String(chunks.length));
}

export const secureStorage = { getItem, setItem, removeItem };
