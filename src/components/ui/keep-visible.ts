import { createContext, use, useEffect, useRef } from 'react';
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  type ScrollViewInstance,
  type TextInputInstance,
} from 'react-native';

import { space } from '@/theme';

// Scrolls a field of this page up until all of it is above the keyboard.
export type KeepVisible = (field: TextInputInstance) => void;
export const KeepVisibleContext = createContext<KeepVisible | null>(null);

// For Screen. iOS makes room for the keyboard as a content inset, which is exactly how much of the
// page it covers: a modal sheet can end above the bottom of the window (on iPad), and an iPad
// keyboard can float. Only scroll events carry the inset, so the first look asks for one.
export function useKeepVisible() {
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const covered = useRef<number | null>(null);
  const waiting = useRef<TextInputInstance | null>(null);

  useEffect(() => {
    const moved = Keyboard.addListener('keyboardWillChangeFrame', () => {
      covered.current = null;
    });
    return () => moved.remove();
  }, []);

  const keepVisible: KeepVisible = (field) => {
    if (!Keyboard.isVisible()) return;
    const inset = covered.current;
    if (inset === null) {
      waiting.current = field;
      scroll.current?.scrollTo({ y: offset.current + 1, animated: false });
      return;
    }
    scroll.current?.measureInWindow((_x, pageY, _w, pageHeight) => {
      field.measureInWindow((_fx, y, _fw, height) => {
        const hidden = y + height + space.lg - (pageY + pageHeight - inset);
        if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
      });
    });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
    covered.current = e.nativeEvent.contentInset?.bottom ?? 0;
    const field = waiting.current;
    waiting.current = null;
    if (field) keepVisible(field);
  };
  return { scroll, onScroll, keepVisible };
}

// For a field that grows as it's typed in. iOS only brings its first line above the keyboard, once.
export function useStayVisible(enabled: boolean) {
  const keepVisible = use(KeepVisibleContext);
  const field = useRef<TextInputInstance>(null);
  const active = enabled && Platform.OS === 'ios' && keepVisible !== null;
  const stay = () => {
    if (active && field.current?.isFocused()) keepVisible(field.current);
  };
  const latest = useRef(stay);
  useEffect(() => {
    latest.current = stay;
  });
  useEffect(() => {
    if (!active) return;
    const shown = Keyboard.addListener('keyboardDidShow', () => latest.current());
    return () => shown.remove();
  }, [active]);
  return { field, stay };
}
