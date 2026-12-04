import * as Sentry from '@sentry/react-native';
import type { ErrorEvent } from '@sentry/react-native';

import { initMonitoring, scrubBreadcrumb, scrubEvent } from '../monitoring';

jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: jest.fn((c: unknown) => c) }));

describe('monitoring', () => {
  beforeEach(() => jest.mocked(Sentry.init).mockClear());

  it('stays off without a DSN', () => {
    expect(initMonitoring(undefined)).toBe(false);
    expect(initMonitoring('')).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('starts without personal data when a DSN is set', () => {
    expect(initMonitoring('https://key@example.ingest.sentry.io/1')).toBe(true);
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        sendDefaultPii: false,
        attachScreenshot: false,
        attachViewHierarchy: false,
        beforeSend: scrubEvent,
        beforeBreadcrumb: scrubBreadcrumb,
      }),
    );
  });

  it('removes user, request, extras and breadcrumb texts from events', () => {
    const event: ErrorEvent = {
      type: undefined,
      message: 'TypeError in RecipeForm',
      user: { id: 'u1', email: 'cook@example.com' },
      request: { url: 'https://example.com' },
      server_name: 'Kevins-Phone',
      extra: { title: 'Grandma secret sauce' },
      tags: { screen: 'recipe/[id]/edit' },
      breadcrumbs: [
        { category: 'console', message: 'Grandma secret sauce' },
        { category: 'touch', message: 'Pressed Grandma secret sauce', data: { label: 'x' } },
        { category: 'navigation', data: { from: '/', to: '/recipe/r1' } },
      ],
    };
    const scrubbed = scrubEvent(event);
    expect(scrubbed).not.toHaveProperty('user');
    expect(scrubbed).not.toHaveProperty('request');
    expect(scrubbed).not.toHaveProperty('server_name');
    expect(scrubbed).not.toHaveProperty('extra');
    expect(scrubbed.tags).toEqual({ screen: 'recipe/[id]/edit' });
    expect(scrubbed.breadcrumbs).toEqual([
      { category: 'touch' },
      { category: 'navigation', data: { from: '/', to: '/recipe/r1' } },
    ]);
    expect(JSON.stringify(scrubbed.breadcrumbs)).not.toContain('Grandma');
  });
});
