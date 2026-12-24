import { describe, expect, it } from 'vitest';
import { NOVITA, novitaDaMostrare } from '../src/lib/novita';

describe('novità dopo un aggiornamento', () => {
  const elenco = [
    { id: 'nuova', voci: ['b'] },
    { id: 'vecchia', voci: ['a'] },
  ];

  it('mostra le novità più recenti se non sono ancora state viste', () => {
    expect(novitaDaMostrare(null, elenco)?.id).toBe('nuova');
    expect(novitaDaMostrare('vecchia', elenco)?.id).toBe('nuova');
  });

  it('non le mostra di nuovo dopo "Ok"', () => {
    expect(novitaDaMostrare('nuova', elenco)).toBeNull();
  });

  it('senza novità non mostra niente', () => {
    expect(novitaDaMostrare(null, [])).toBeNull();
  });

  it('gli id sono tutti diversi e ogni aggiornamento ha almeno una voce', () => {
    expect(new Set(NOVITA.map((n) => n.id)).size).toBe(NOVITA.length);
    for (const n of NOVITA) expect(n.voci.length).toBeGreaterThan(0);
  });
});
