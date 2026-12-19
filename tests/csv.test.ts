import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvLine } from '../data/scripts/csv';

describe('parseCsvLine', () => {
  it('mantiene le virgole dentro le virgolette', () => {
    expect(parseCsvLine('"169736","sr_legacy_food","Pasta, dry, enriched","20"')).toEqual([
      '169736',
      'sr_legacy_food',
      'Pasta, dry, enriched',
      '20',
    ]);
  });

  it('gestisce le virgolette doppie e i campi vuoti', () => {
    expect(parseCsvLine('"medium (7"" long)","",""')).toEqual(['medium (7" long)', '', '']);
  });
});

describe('parseCsv', () => {
  it('usa la prima riga come intestazione e salta le righe vuote', () => {
    expect(parseCsv('"id","name"\r\n"1","Protein"\r\n\r\n')).toEqual([{ id: '1', name: 'Protein' }]);
  });
});
