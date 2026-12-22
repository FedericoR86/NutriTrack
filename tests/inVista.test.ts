import { describe, expect, it } from 'vitest';
import { quantoScorrere } from '../src/lib/inVista';

// schermo alto 800, barra in basso alta 70 → si vede fino a 800 - 70 - 12 = 718
describe('tendine in vista', () => {
  it('non scorre se la tendina si vede già tutta', () => {
    expect(quantoScorrere(300, 700, 800, 70)).toBe(0);
  });
  it('scorre quanto basta per mostrarla sopra la barra', () => {
    expect(quantoScorrere(500, 900, 800, 70)).toBe(182);
  });
  it('se è più alta dello schermo si ferma con il titolo in cima', () => {
    expect(quantoScorrere(600, 1700, 800, 70)).toBe(588);
  });
});
