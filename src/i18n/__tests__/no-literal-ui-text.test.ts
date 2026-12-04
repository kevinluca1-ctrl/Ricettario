/** @jest-environment node */
import { execFileSync } from 'node:child_process';
import path from 'node:path';

// Guards the i18n lint rule: hard-coded text the user reads must fail, while props
// that are never text (icons, modes, test ids) need no allowlist entry.
// Runs the real ESLint CLI: its config loader and plugins do not work inside Jest.
const ROOT = path.join(__dirname, '../../..');
const ESLINT = path.join(ROOT, 'node_modules/eslint/bin/eslint.js');

type Result = { messages: { ruleId: string | null; message: string }[] };

function literalStringErrors(code: string): string[] {
  let output: string;
  try {
    output = execFileSync(
      process.execPath,
      [ESLINT, '--stdin', '--stdin-filename', 'src/features/example/Example.tsx', '-f', 'json'],
      { cwd: ROOT, input: code, encoding: 'utf8' },
    );
  } catch (error) {
    // ESLint exits with 1 when it finds problems; the report is still on stdout.
    output = (error as { stdout: string }).stdout;
  }
  const [result] = JSON.parse(output) as Result[];
  return (result?.messages ?? [])
    .filter((message) => message.ruleId === 'i18next/no-literal-string')
    .map((message) => message.message);
}

describe('no hard-coded UI text', () => {
  jest.setTimeout(30000);

  it('flags text in JSX and in text props', () => {
    const errors = literalStringErrors(`
      export function Example() {
        return (
          <>
            <Text>Hello</Text>
            <Button label="Save" />
            <IconButton accessibilityLabel="Delete" />
            <Dialog title="Sure?" confirmLabel="Yes" />
            <Searchbar placeholder="Search" />
          </>
        );
      }
    `);
    expect(errors).toHaveLength(6);
  });

  it('accepts props that are never text', () => {
    const errors = literalStringErrors(`
      export function Example() {
        return (
          <Button
            icon="chef-hat"
            mode="contained"
            testID="start-cooking"
            confirmTestID="confirm"
            keyboardType="number-pad"
            contentFit="cover"
          />
        );
      }
    `);
    expect(errors).toEqual([]);
  });
});
