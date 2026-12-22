/** @jest-environment node */
import { execFileSync } from 'child_process';
import { join } from 'path';

// The Edge Function runs copies of draft.ts, units.ts and extract.ts. A stale copy would
// make the function validate against an older contract than the app.
describe('Edge Function shared files', () => {
  it('are in sync with src (run `node scripts/sync-functions.mjs` to fix)', () => {
    expect(() =>
      execFileSync('node', [join(__dirname, '../../scripts/sync-functions.mjs'), '--check'], {
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});
