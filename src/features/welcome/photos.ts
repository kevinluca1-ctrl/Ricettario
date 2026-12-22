import type { ImageSourcePropType } from 'react-native';

/**
 * Bundled food photos from Unsplash (free licence, docs/SOURCES.md), so the first screen works
 * offline and asks no server.
 */
export const WELCOME_PHOTOS = {
  pizza: require('../../../assets/welcome/pizza.jpg') as ImageSourcePropType,
  penne: require('../../../assets/welcome/penne.jpg') as ImageSourcePropType,
  bread: require('../../../assets/welcome/bread.jpg') as ImageSourcePropType,
  cake: require('../../../assets/welcome/cake.jpg') as ImageSourcePropType,
  soup: require('../../../assets/welcome/soup.jpg') as ImageSourcePropType,
  bowl: require('../../../assets/welcome/bowl.jpg') as ImageSourcePropType,
  noodles: require('../../../assets/welcome/noodles.jpg') as ImageSourcePropType,
  toast: require('../../../assets/welcome/toast.jpg') as ImageSourcePropType,
  salad: require('../../../assets/welcome/salad.jpg') as ImageSourcePropType,
  tagliatelle: require('../../../assets/welcome/tagliatelle.jpg') as ImageSourcePropType,
  pancakes: require('../../../assets/welcome/pancakes.jpg') as ImageSourcePropType,
  ramen: require('../../../assets/welcome/ramen.jpg') as ImageSourcePropType,
  farfalle: require('../../../assets/welcome/farfalle.jpg') as ImageSourcePropType,
  curry: require('../../../assets/welcome/curry.jpg') as ImageSourcePropType,
  beef: require('../../../assets/welcome/beef.jpg') as ImageSourcePropType,
} as const;

export type WelcomePhoto = keyof typeof WELCOME_PHOTOS;
