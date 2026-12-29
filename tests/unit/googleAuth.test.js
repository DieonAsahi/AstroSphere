import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { webcrypto } from 'node:crypto';
import { generateNoncePair } from '../../app/utils/googleAuth.js';

describe('googleAuth', () => {
  const prevWindow = globalThis.window;

  beforeAll(() => {
    globalThis.window = { crypto: webcrypto };
  });

  afterAll(() => {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
  });
  describe('generateNoncePair', () => {
    it('menghasilkan rawNonce dan hashedNonce SHA-256 hex yang unik di setiap pemanggilan', async () => {
      const pair1 = await generateNoncePair();
      const pair2 = await generateNoncePair();

      expect(pair1.rawNonce).toBeTruthy();
      expect(pair1.hashedNonce).toBeTruthy();
      expect(pair1.rawNonce).not.toBe(pair2.rawNonce);
      expect(pair1.hashedNonce).not.toBe(pair2.hashedNonce);

      // Format SHA-256 hex: tepat 64 karakter heksadesimal
      expect(pair1.hashedNonce).toMatch(/^[0-9a-f]{64}$/);
      expect(pair2.hashedNonce).toMatch(/^[0-9a-f]{64}$/);
    });

    it('memastikan hash SHA-256 dari rawNonce cocok dengan hashedNonce', async () => {
      const { rawNonce, hashedNonce } = await generateNoncePair();
      const encoded = new TextEncoder().encode(rawNonce);
      const digest = await webcrypto.subtle.digest('SHA-256', encoded);
      const expectedHex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');

      expect(hashedNonce).toBe(expectedHex);
    });
  });
});
