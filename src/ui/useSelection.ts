import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, type AccessibilityActionEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

const LONG_PRESS = 'longpress';

export type Selection = {
  /** Something is selected: a tap adds or removes instead of opening. */
  active: boolean;
  /** What is selected and still in the list. */
  ids: readonly string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  clear: () => void;
  selectAll: () => void;
  allSelected: boolean;
  /** Everything a row needs: press and hold selects, a tap opens or, while selecting, adds. */
  row: (id: string, open: () => void) => RowProps;
};

export type RowProps = {
  onPress: () => void;
  onLongPress: () => void;
  accessibilityActions: { name: string; label: string }[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
};

/**
 * Selecting several things in a list (press and hold). Works the same everywhere. What leaves the
 * list, by a filter or by being deleted, is no longer selected. Back ends it.
 */
export function useSelection(listed: readonly string[]): Selection {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const ids = useMemo(() => listed.filter((id) => chosen.has(id)), [listed, chosen]);
  const active = ids.length > 0;

  const clear = useCallback(() => setChosen(new Set()), []);
  const toggle = useCallback(
    (id: string) =>
      setChosen((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );

  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      clear();
      return true;
    });
    return () => subscription.remove();
  }, [active, clear]);

  const label = t('select.action');
  return {
    active,
    ids,
    has: (id) => chosen.has(id),
    toggle,
    clear,
    selectAll: () => setChosen(new Set(listed)),
    allSelected: ids.length === listed.length,
    row: (id, open) => ({
      onPress: () => (active ? toggle(id) : open()),
      onLongPress: () => toggle(id),
      accessibilityActions: [{ name: LONG_PRESS, label }],
      onAccessibilityAction: (event) => {
        if (event.nativeEvent.actionName === LONG_PRESS) toggle(id);
      },
    }),
  };
}
