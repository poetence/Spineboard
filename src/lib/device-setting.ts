// A small choice remembered on this device, like which view a list opens in. Not for anything
// private or anything that should follow the account.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

const cache = new Map<string, string | null>();
const listeners = new Set<() => void>();
const storageKey = (key: string) => `spineboard.${key}`;

function read(key: string): string | null {
  if (!cache.has(key)) {
    let value: string | null = null;
    try {
      value =
        Platform.OS === 'web'
          ? localStorage.getItem(storageKey(key))
          : SecureStore.getItem(storageKey(key));
    } catch {
      // Storage can be blocked (private browsing, a locked keychain): use the default.
    }
    cache.set(key, value);
  }
  return cache.get(key) ?? null;
}

function write(key: string, value: string) {
  cache.set(key, value);
  try {
    if (Platform.OS === 'web') localStorage.setItem(storageKey(key), value);
    else SecureStore.setItem(storageKey(key), value);
  } catch {
    // Still applies until the app closes.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// The first option is the default, and what the server renders.
export function useDeviceSetting<T extends string>(key: string, options: readonly [T, ...T[]]) {
  const stored = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const value = options.find((option) => option === stored) ?? options[0];
  return [value, (next: T) => write(key, next)] as const;
}
