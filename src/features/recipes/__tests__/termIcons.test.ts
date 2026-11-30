import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json';

import { TERM_SEED } from '@/db/seed/terms';
import { ALL_TERM_ICON_NAMES, flagEmoji, termIcon } from '../termIcons';

describe('term icons', () => {
  it('only uses icon names that exist in the icon font', () => {
    const missing = ALL_TERM_ICON_NAMES.filter((name) => !(name in glyphs));
    expect(missing).toEqual([]);
  });

  it('gives every seeded course and tag its own icon (no fallback)', () => {
    const fallback = TERM_SEED.filter((term) => term.kind !== 'cuisine').filter((term) => {
      const icon = termIcon(term);
      return (
        icon.kind === 'icon' &&
        (icon.name === 'tag-outline' || icon.name === 'silverware-fork-knife')
      );
    });
    expect(fallback.map((term) => term.id)).toEqual([]);
  });

  it('shows flags for national cuisines and icons for the rest', () => {
    expect(flagEmoji('it')).toBe('\u{1F1EE}\u{1F1F9}');
    expect(termIcon({ id: 'cuisine.italian', kind: 'cuisine' })).toEqual({
      kind: 'emoji',
      value: '\u{1F1EE}\u{1F1F9}',
    });
    expect(termIcon({ id: 'cuisine.fusion', kind: 'cuisine' })).toEqual({
      kind: 'icon',
      name: 'creation-outline',
    });
    expect(termIcon({ id: 'cuisine.balkan', kind: 'cuisine' })).toEqual({
      kind: 'icon',
      name: 'earth',
    });
  });

  it('uses the group icon for custom tags', () => {
    expect(termIcon({ id: 'tag.custom.123', kind: 'tag', group: null })).toEqual({
      kind: 'icon',
      name: 'tag-outline',
    });
    expect(termIcon({ id: 'tag.custom.123', kind: 'tag', group: 'technique' })).toEqual({
      kind: 'icon',
      name: 'chef-hat',
    });
  });
});
