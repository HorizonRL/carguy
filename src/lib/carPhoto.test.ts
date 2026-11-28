import { describe, expect, it } from 'vitest';
import { pickPhoto } from './carPhoto';

const c = (title: string, index: number, file: string) => ({ title, index, file, thumb: 'u/' + file });

describe('pickPhoto', () => {
  it('only accepts the exact model article (incl. generation pages)', () => {
    const p = pickPhoto(
      [c('Toyota Yaris Cross', 1, '2021_Toyota_Yaris_Cross.jpg'), c('Toyota Yaris (XP210)', 2, '2020_Toyota_Yaris_HEV_Front.jpg')],
      'Toyota', 'Yaris', 2021,
    );
    expect(p?.title).toBe('Toyota Yaris (XP210)');
  });

  it('prefers the image closest to the model year', () => {
    const p = pickPhoto(
      [c('Toyota Yaris', 1, '2024_Toyota_Yaris_Front.jpg'), c('Toyota Yaris (XP130)', 2, '2012_Toyota_Yaris_Front.jpg')],
      'Toyota', 'Yaris', 2013,
    );
    expect(p?.file).toBe('2012_Toyota_Yaris_Front.jpg');
  });

  it('returns null when nothing matches', () => {
    expect(pickPhoto([c('Terrafirma Dyip', 1, 'x.jpg')], 'Kia', 'Picanto', 2019)).toBeNull();
  });
});
