import { isbnFromBarcode } from './isbn';

describe('isbnFromBarcode', () => {
  it('accepts Bookland EAN-13s with a valid check digit', () => {
    expect(isbnFromBarcode('9780765326355')).toBe('9780765326355');
    expect(isbnFromBarcode(' 9791032305690 ')).toBe('9791032305690');
  });

  it('refuses other barcodes and bad check digits', () => {
    expect(isbnFromBarcode('5012345678900')).toBeNull();
    expect(isbnFromBarcode('9780765326356')).toBeNull();
    expect(isbnFromBarcode('0765326353')).toBeNull();
    expect(isbnFromBarcode('')).toBeNull();
  });
});
