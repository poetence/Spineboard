import { base64ToArrayBuffer } from './base64';

it('decodes base64 to the original bytes', () => {
  // The first bytes of a JPEG: FF D8 FF E0.
  expect([...new Uint8Array(base64ToArrayBuffer('/9j/4A=='))]).toEqual([0xff, 0xd8, 0xff, 0xe0]);
  expect(base64ToArrayBuffer('').byteLength).toBe(0);
});
