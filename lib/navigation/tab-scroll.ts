import { useCallback, useEffect, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';
import { useFocusEffect } from 'expo-router';

const resets = new Map<string, () => void>();
const offsets = new Map<string, number>();
const startAtTop = new Set<string>();

export function registerTabScroll(name: string, reset: () => void): () => void {
  resets.set(name, reset);
  return () => {
    if (resets.get(name) === reset) resets.delete(name);
  };
}

export function scrollTabToTop(name: string): void {
  offsets.set(name, 0);
  resets.get(name)?.();
}

export function openTabAtTop(name: string): void {
  startAtTop.add(name);
  scrollTabToTop(name);
}

export function useTabScroll(name: string) {
  const ref = useRef<ScrollViewInstance>(null);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (startAtTop.has(name)) {
      offsets.set(name, 0);
      return;
    }
    offsets.set(name, event.nativeEvent.contentOffset.y);
  }, [name]);

  useEffect(() => registerTabScroll(name, () => {
    ref.current?.scrollTo({ y: 0, animated: false });
  }), [name]);

  useFocusEffect(useCallback(() => {
    if (startAtTop.has(name)) {
      startAtTop.delete(name);
      offsets.set(name, 0);
      ref.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    const y = offsets.get(name) ?? 0;
    if (y <= 0) return;
    let frame = 0;
    let pending = 0;
    const restore = () => {
      ref.current?.scrollTo({ y, animated: false });
      frame += 1;
      if (frame < 3) pending = requestAnimationFrame(restore);
    };
    pending = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(pending);
  }, [name]));

  return { ref, onScroll };
}
