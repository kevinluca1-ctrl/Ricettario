import type { ComponentProps } from 'react';
import { ScrollView } from 'react-native';

import { RevealContext, useReveal } from './reveal';

/** The scrolling part of a window or sheet. What the guide frames in it comes into view. */
export function RevealScroll(props: Omit<ComponentProps<typeof ScrollView>, 'ref' | 'onScroll'>) {
  const { scroll, reveal, onScroll } = useReveal();
  return (
    <RevealContext.Provider value={reveal}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        {...props}
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
      />
    </RevealContext.Provider>
  );
}
