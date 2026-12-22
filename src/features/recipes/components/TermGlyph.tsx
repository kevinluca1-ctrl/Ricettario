import { Icon, Text } from 'react-native-paper';

import type { TermIcon } from '../termIcons';

type Props = { icon: TermIcon; size: number; color: string };

/** Icon of a term; the flag for a national cuisine. */
export function TermGlyph({ icon, size, color }: Props) {
  if (icon.kind === 'emoji')
    return (
      <Text style={{ fontSize: size - 2, lineHeight: size + 2, marginRight: 2 }}>{icon.value}</Text>
    );
  return <Icon source={icon.name} size={size} color={color} />;
}
