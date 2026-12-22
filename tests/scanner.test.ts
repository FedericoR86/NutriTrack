import { describe, expect, it } from 'vitest';
import { cifraControlloValida, normalizzaCodice } from '../src/lib/scanner';

describe('codici letti dalla fotocamera', () => {
  it('accetta i codici con la cifra di controllo giusta', () => {
    expect(cifraControlloValida('3017620422003')).toBe(true); // EAN-13
    expect(cifraControlloValida('8076800195057')).toBe(true); // EAN-13
    expect(cifraControlloValida('96385074')).toBe(true); // EAN-8
    expect(cifraControlloValida('036000291452')).toBe(true); // UPC-A
  });

  it('scarta le letture sbagliate', () => {
    expect(cifraControlloValida('3017620422004')).toBe(false);
    expect(cifraControlloValida('8076800195050')).toBe(false);
    expect(cifraControlloValida('12345')).toBe(false);
    expect(cifraControlloValida('abc')).toBe(false);
  });

  it('UPC-A diventa EAN-13 con uno 0 davanti', () => {
    expect(normalizzaCodice('036000291452')).toBe('0036000291452');
    expect(normalizzaCodice('3017620422003')).toBe('3017620422003');
  });
});
