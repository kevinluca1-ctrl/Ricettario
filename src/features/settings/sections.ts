/** The topics of the settings, each on a page of its own, in the order a user needs them. */
export const SETTINGS_SECTIONS = [
  { key: 'display', icon: 'translate' },
  { key: 'food', icon: 'food-apple-outline' },
  { key: 'shopping', icon: 'cart-outline' },
  { key: 'online', icon: 'creation-outline' },
  { key: 'data', icon: 'cloud-upload-outline' },
  { key: 'about', icon: 'information-outline' },
] as const;

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]['key'];
export type SettingsHref = `/settings/${SettingsSection}`;

export const settingsHref = <K extends SettingsSection>(key: K) => `/settings/${key}` as const;
