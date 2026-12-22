// Lets something inside a scrolling area ask to be brought into view, without knowing the area.
import { createContext, useCallback, useRef, type ComponentRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';

import { spacing } from '@/theme';

import { scrollToShow } from './keyboardSpace';

type Measure = (x: number, y: number, width: number, height: number) => void;
export type Measurable = { measureInWindow: (callback: Measure) => void };

/** Scrolls the nearest area until this is visible; null outside of one. */
export const RevealContext = createContext<((target: Measurable) => void) | null>(null);

/** How far to scroll, down or up, until `target` is inside `visible`. */
export function revealBy(
  target: { top: number; bottom: number },
  visible: { top: number; bottom: number },
): number {
  return target.top < visible.top ? target.top - visible.top : scrollToShow(target, visible);
}

/** For a ScrollView: spread `scrollProps` on it and give `reveal` to the RevealContext. */
export function useReveal() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const reveal = useCallback((target: Measurable) => {
    const area = scroll.current as unknown as Partial<Measurable> | null;
    area?.measureInWindow?.((_x, areaTop, _width, areaHeight) => {
      target.measureInWindow((_left, top, _w, height) => {
        const by = revealBy(
          { top: top - spacing.lg, bottom: top + height + spacing.lg },
          { top: areaTop, bottom: areaTop + areaHeight },
        );
        if (by !== 0) {
          scroll.current?.scrollTo({ y: Math.max(0, offset.current + by), animated: true });
        }
      });
    });
  }, []);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);
  return { scroll, offset, reveal, onScroll };
}
