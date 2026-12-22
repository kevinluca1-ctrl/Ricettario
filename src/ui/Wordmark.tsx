import { Image, useColorScheme } from 'react-native';

const POSITIVE = require('../../assets/brand/wordmark-positive.png');
const NEGATIVE = require('../../assets/brand/wordmark-negative.png');
const WHITE = require('../../assets/brand/wordmark-white.png');
/** Width to height of the brand kit's wordmark. */
const RATIO = 1472 / 400;
const NAME = 'Ricettario';

type Props = {
  width: number;
  /** White, for use on photos. Otherwise it follows light and dark mode. */
  onPhoto?: boolean;
};

/** The Ricettario logo as delivered in the brand kit; never typeset or recoloured in code. */
export function Wordmark({ width, onPhoto = false }: Props) {
  const dark = useColorScheme() === 'dark';
  return (
    <Image
      source={onPhoto ? WHITE : dark ? NEGATIVE : POSITIVE}
      style={{ width, height: width / RATIO }}
      resizeMode="contain"
      accessibilityRole="image"
      accessibilityLabel={NAME}
      testID="wordmark"
    />
  );
}
