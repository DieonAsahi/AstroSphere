import { describe, it, expect } from 'vitest';
import {
  isSafeMediaUrl,
  sanitizeMediaUrl,
  parseReferenceItems,
  renderReferenceHtml,
} from '../../app/utils/mediaSecurity.js';

describe('mediaSecurity', () => {
  describe('isSafeMediaUrl', () => {
    it('mengizinkan URL HTTPS yang valid dan path relatif lokal yang aman', () => {
      expect(isSafeMediaUrl('https://science.nasa.gov/earth/')).toBe(true);
      expect(isSafeMediaUrl('http://localhost:3000/img/bg-earth.webp')).toBe(true);
      expect(isSafeMediaUrl('/img/guide/slide-1-1-navigasi.webp')).toBe(true);
      expect(isSafeMediaUrl('/models/ships/astra.glb')).toBe(true);
    });

    it('menolak skema berbahaya, protocol-relative URL, traversal, dan input tidak valid', () => {
      expect(isSafeMediaUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeMediaUrl('JAVASCRIPT:alert(1)')).toBe(false);
      expect(isSafeMediaUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
      expect(isSafeMediaUrl('vbscript:msgbox(1)')).toBe(false);
      expect(isSafeMediaUrl('//evil.com/payload.js')).toBe(false);
      expect(isSafeMediaUrl('/img/../secret.txt')).toBe(false);
      expect(isSafeMediaUrl('https://example.com\\evil')).toBe(false);
      expect(isSafeMediaUrl('http://example.com/insecure')).toBe(false);
      expect(isSafeMediaUrl('')).toBe(false);
      expect(isSafeMediaUrl('   ')).toBe(false);
      expect(isSafeMediaUrl(null)).toBe(false);
      expect(isSafeMediaUrl(undefined)).toBe(false);
      expect(isSafeMediaUrl(12345)).toBe(false);
    });
  });

  describe('sanitizeMediaUrl', () => {
    it('mengembalikan URL yang sudah di-trim jika aman atau fallback jika berbahaya', () => {
      expect(sanitizeMediaUrl('  https://nasa.gov/mars  ')).toBe('https://nasa.gov/mars');
      expect(sanitizeMediaUrl('javascript:alert(1)', '/img/fallback.png')).toBe('/img/fallback.png');
    });
  });

  describe('parseReferenceItems', () => {
    it('memecah 1 referensi menjadi segmen teks label dan link URL', () => {
      const items = parseReferenceItems('NASA Science - https://science.nasa.gov/mars/');
      expect(items).toHaveLength(1);
      expect(items[0].hasLink).toBe(true);
      expect(items[0].segments).toEqual([
        { type: 'text', text: 'NASA Science - ' },
        { type: 'link', text: 'https://science.nasa.gov/mars/', url: 'https://science.nasa.gov/mars/' },
      ]);
    });

    it('memecah 2 referensi yang dipisahkan oleh "|" secara rapi', () => {
      const items = parseReferenceItems(
        'NASA Science - https://science.nasa.gov/earth/ | NASA NSSDCA - https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html'
      );
      expect(items).toHaveLength(2);
      expect(items[0].segments[1].url).toBe('https://science.nasa.gov/earth/');
      expect(items[1].segments[1].url).toBe('https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html');
    });

    it('mengembalikan array kosong untuk input kosong, null, atau undefined', () => {
      expect(parseReferenceItems('')).toEqual([]);
      expect(parseReferenceItems(null)).toEqual([]);
      expect(parseReferenceItems(undefined)).toEqual([]);
    });
  });

  describe('renderReferenceHtml', () => {
    it('melakukan escaping XSS pada teks dan tidak merender tautan tidak aman', () => {
      const html = renderReferenceHtml(
        '<script>alert(1)</script> <img src=x onerror="alert(2)"> - https://science.nasa.gov/sun/'
      );
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img');
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(html).toContain('&quot;alert(2)&quot;');
      expect(html).toContain('<a href="https://science.nasa.gov/sun/" target="_blank" rel="noopener noreferrer"');
    });
  });
});
