import { isUuid } from './uuid';

describe('isUuid', () => {
  it('accepts uuids in either case', () => {
    expect(isUuid('d059bc59-7259-4974-9a52-0ca0b2daac41')).toBe(true);
    expect(isUuid('D059BC59-7259-4974-9A52-0CA0B2DAAC41')).toBe(true);
  });

  it('rejects anything else', () => {
    for (const value of [
      '',
      'foo',
      'd059bc59-7259-4974-9a52-0ca0b2daac4',
      ' d059bc59-7259-4974-9a52-0ca0b2daac41',
    ]) {
      expect(isUuid(value)).toBe(false);
    }
  });
});
