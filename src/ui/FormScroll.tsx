import { useCallback, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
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
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const { ref } = area;

  const reveal = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    if (space === 0 || !focused.current || !input) return;
    ref.current?.measureInWindow((_x, areaTop, _width, areaHeight) => {
      input.measureInWindow((_left, top, _w, height) => {
        const by = scrollToShow(
          { top: top - spacing.lg, bottom: top + height + spacing.lg },
          { top: areaTop, bottom: areaTop + areaHeight - space },
        );
        if (by > 0) scroll.current?.scrollTo({ y: offset.current + by, animated: true });
      });
    });
  }, [space, focused, ref]);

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
      style={[styles.area, { paddingBottom: space }]}
      testID="form-scroll"
    >
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={contentContainerStyle}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        onContentSizeChange={reveal}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1 },
});
