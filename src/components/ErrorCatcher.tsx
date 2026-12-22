import * as Sentry from '@sentry/react-native';
import { router } from 'expo-router';
import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorScreen } from './ErrorScreen';

type Props = {
  children: ReactNode;
  /** The outermost one has no app around it to go back to. */
  outermost?: boolean;
};

/**
 * Catches an error while drawing what is inside. Without it a release build would close or stay
 * blank. Every screen has its own (app/_layout.tsx), so one broken screen leaves the rest usable.
 */
export class ErrorCatcher extends Component<Props, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown) {
    // Does nothing unless crash reports are configured (lib/monitoring.ts).
    Sentry.captureException(error);
  }

  private readonly retry = () => this.setState({ error: null });

  private readonly home = () => {
    this.setState({ error: null });
    router.replace('/');
  };

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Broken
        error={error}
        onRetry={this.retry}
        onHome={this.props.outermost ? undefined : this.home}
      />
    );
  }
}

function Broken({
  error,
  onRetry,
  onHome,
}: {
  error: Error;
  onRetry: () => void;
  onHome?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ErrorScreen
      title={t('error.title')}
      body={t('error.body')}
      message={error.message}
      onRetry={onRetry}
      onHome={onHome}
    />
  );
}
