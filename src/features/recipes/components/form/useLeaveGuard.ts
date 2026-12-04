import { useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';

/**
 * Asks before leaving a screen with unsaved changes. The navigation action is kept
 * until the user decides; "Discard" first turns the guard off, then leaves in an
 * effect, otherwise the guard would catch the same action again.
 */
export function useLeaveGuard(active: boolean) {
  const navigation = useNavigation();
  type LeaveAction = Parameters<typeof navigation.dispatch>[0];
  const [pendingLeave, setPendingLeave] = useState<LeaveAction | null>(null);
  const [discarding, setDiscarding] = useState<LeaveAction | null>(null);

  usePreventRemove(active && !discarding, ({ data }) => {
    setPendingLeave(data.action);
  });

  useEffect(() => {
    if (discarding) navigation.dispatch(discarding);
  }, [discarding, navigation]);

  return {
    /** True while the "discard changes?" question is open. */
    asking: pendingLeave !== null,
    keepEditing: () => setPendingLeave(null),
    discard: () => {
      setDiscarding(pendingLeave);
      setPendingLeave(null);
    },
  };
}
