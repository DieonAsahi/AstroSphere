import { describe, it, expect } from 'vitest';
import {
  canBind,
  resolveKeymap,
  sanitizeKeys,
  keyLabel,
  keyLabels,
} from '../../app/data/keymap.js';

describe('keymap', () => {
  it('canBind menolak tombol sistem tercadang dan menerima tombol valid', () => {
    expect(canBind('Escape')).toBe(false);
    expect(canBind('Tab')).toBe(false);
    expect(canBind('F5')).toBe(false);
    expect(canBind('')).toBe(false);
    expect(canBind('KeyM')).toBe(true);
    expect(canBind('Space')).toBe(true);
  });

  it('resolveKeymap menggabungkan pemetaan bawaan dengan kustomisasi pemain', () => {
    const map = resolveKeymap({ map: 'KeyN', turbo: 'ShiftLeft' });
    expect(map.map).toEqual(['KeyN']);
    expect(map.turbo).toEqual(['ShiftLeft']);
    expect(map.stop).toEqual(['Space']);
  });

  it('sanitizeKeys menyaring hanya aksi valid dengan tombol yang boleh di-bind', () => {
    const clean = sanitizeKeys({
      map: 'KeyN',
      stop: 'Escape',
      unknownAction: 'KeyZ',
      up: 123,
    });
    expect(clean).toEqual({ map: 'KeyN' });
  });

  it('keyLabel dan keyLabels memformat kode tombol dengan ramah', () => {
    expect(keyLabel('KeyM')).toBe('M');
    expect(keyLabel('Space')).toBe('Spasi');
    expect(keyLabel('ArrowUp')).toBe('↑');
    expect(keyLabel('')).toBe('—');
    expect(keyLabels(['ShiftLeft', 'ShiftRight'])).toEqual(['Shift']);
  });
});
