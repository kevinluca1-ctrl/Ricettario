import { photoCredit, plainText } from '../credit';

describe('photo credit', () => {
  it('credits nothing for own photos', () => {
    expect(photoCredit({ source: 'own', author: 'Me', license: null })).toBeNull();
  });

  it('joins author and license', () => {
    expect(
      photoCredit({ source: 'wikimedia', author: 'Jane Doe', license: 'CC BY-SA 4.0' }),
    ).toEqual({ source: 'wikimedia', credit: 'Jane Doe, CC BY-SA 4.0' });
    expect(photoCredit({ source: 'import', author: null, license: null })).toEqual({
      source: 'import',
      credit: null,
    });
    expect(photoCredit({ source: 'wikimedia', author: null, license: 'Public domain' })).toEqual({
      source: 'wikimedia',
      credit: 'Public domain',
    });
  });

  it('strips the HTML that Commons metadata carries', () => {
    expect(plainText('<a href="//commons.wikimedia.org/wiki/User:X">Jane&nbsp;Doe</a>\n')).toBe(
      'Jane Doe',
    );
    expect(plainText('<span>Tom &amp; Jerry</span>')).toBe('Tom & Jerry');
    expect(plainText(' <br> ')).toBeNull();
    expect(plainText(null)).toBeNull();
  });
});
