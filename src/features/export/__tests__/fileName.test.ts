/** @jest-environment node */
import { shareFileName } from '../fileName';

const date = new Date(2026, 11, 2, 23, 30);

describe('name of a shared file', () => {
  it('puts the recipe first, then who shared it and the day', () => {
    expect(shareFileName('Spaghetti alla carbonara', 'pdf', { author: 'Kevin L.', date })).toBe(
      'Spaghetti-alla-carbonara_Kevin-L_2026-12-02.pdf',
    );
    expect(shareFileName('Käsespätzle', 'docx', { date })).toBe('Käsespätzle_2026-12-02.docx');
  });

  it('leaves out what file systems, links and chats stumble over', () => {
    expect(shareFileName(' Mac & Cheese: "best" 1/2 🍝? ', 'pdf', { date })).toBe(
      'Mac-Cheese-best-1-2_2026-12-02.pdf',
    );
    expect(shareFileName('../../secret', 'pdf', { date })).toBe('secret_2026-12-02.pdf');
    expect(shareFileName('🍝', 'pdf', { author: ' ', date })).toBe('Ricettario_2026-12-02.pdf');
    expect(shareFileName('김치찌개', 'pdf', { date })).toBe('김치찌개_2026-12-02.pdf');
  });

  it('cuts a long title between words', () => {
    const name = shareFileName(
      'Grandmother slow cooked lamb with artichokes and wild fennel',
      'pdf',
      {
        date,
      },
    );
    expect(name.length).toBeLessThanOrEqual(60 + '_2026-12-02.pdf'.length);
    const long = shareFileName(`${'word '.repeat(30)}`, 'pdf', { date });
    expect(long).toMatch(/^(word-)+word_2026-12-02\.pdf$/);
    expect(shareFileName('x'.repeat(200), 'pdf', { date })).toBe(
      `${'x'.repeat(60)}_2026-12-02.pdf`,
    );
  });
});
