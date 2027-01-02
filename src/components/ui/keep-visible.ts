import { createContext, use, useEffect, useRef } from 'react';
import {
  type HostInstance,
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

// For Screen: `page` is the view that reaches the bottom of the window. Everything is measured from
// that bottom edge, because a modal sheet's top is lower on screen than React Native thinks.
export function useKeepVisible() {
  const page = useRef<HostInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const keepVisible: KeepVisible = (field) => {
    const keyboard = Keyboard.metrics();
    if (!keyboard) return;
    page.current?.measureInWindow((_x, pageY, _w, pageHeight) => {
      field.measureInWindow((_fx, y, _fw, height) => {
        const hidden = y + height + space.lg - (pageY + pageHeight - keyboard.height);
        if (hidden > 0) scroll.current?.scrollTo({ y: offset.current + hidden, animated: true });
      });
    });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  };
  return { page, scroll, onScroll, keepVisible };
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
