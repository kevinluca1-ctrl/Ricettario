/** Where the app lives in public: source code, releases and a place to report problems. */
export const REPOSITORY = 'kevinluca1-ctrl/Ricettario';
export const REPOSITORY_URL = `https://github.com/${REPOSITORY}`;
export const ISSUES_URL = `${REPOSITORY_URL}/issues`;
export const RELEASES_URL = `${REPOSITORY_URL}/releases`;

/**
 * The page with the legal notice and the full privacy policy, opened at the given language. It names a
 * person, so it is not in this repository, and a copy of the app has to bring its own: null without one.
 */
export function legalUrl(
  language: string,
  page = process.env.EXPO_PUBLIC_LEGAL_URL,
): string | null {
  return page ? `${page}#${language}` : null;
}
