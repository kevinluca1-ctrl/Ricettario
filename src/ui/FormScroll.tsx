import { useCallback, useEffect, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { spacing } from '@/theme';

import { scrollToShow, useKeyboardSpace } from './keyboardSpace';
import { RevealContext, useReveal } from './reveal';

/**
 * The scrolling part of a page with text fields. It ends where the keyboard begins and brings
 * the field being typed in into view, also while that field grows.
 */
export function FormScroll({
  children,
  contentContainerStyle,
}: {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const { space, focused, area } = useKeyboardSpace();
  const { scroll, offset, reveal: revealTarget, onScroll } = useReveal();
  const { ref } = area;

  const reveal = useCallback(() => {
    if (space === 0 || !focused.current) return;
    // Asked only with a keyboard on screen: the web has no such function.
    const input = TextInput.State.currentlyFocusedInput();
    if (!input) return;
    ref.current?.measureInWindow((_x, areaTop, _width, areaHeight) => {
      input.measureInWindow((_left, top, _w, height) => {
        const by = scrollToShow(
          { top: top - spacing.lg, bottom: top + height + spacing.lg },
          { top: areaTop, bottom: areaTop + areaHeight - space },
        );
        if (by > 0) scroll.current?.scrollTo({ y: offset.current + by, animated: true });
      });
    });
  }, [space, focused, ref, scroll, offset]);

  useEffect(() => {
    // One frame later the smaller scroll area is on screen and can scroll that far.
    const frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [reveal]);

  return (
    <View
      ref={ref}
      onFocus={() => {
        area.onFocus();
        requestAnimationFrame(reveal);
      }}
      onBlur={area.onBlur}
      onLayout={area.onLayout}
      style={[styles.area, { paddingBottom: space }]}
      testID="form-scroll"
    >
      <RevealContext.Provider value={revealTarget}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={contentContainerStyle}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onContentSizeChange={reveal}
        >
          {children}
        </ScrollView>
      </RevealContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1 },
});
