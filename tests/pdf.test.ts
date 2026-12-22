import { describe, expect, it } from 'vitest';
import { giorniDellaSettimana } from '../src/lib/date';
import { IMPOSTAZIONI_INIZIALI, type Voce } from '../src/lib/db/db';
import { ALIMENTI } from '../src/lib/foods';
import { creaPdf, nomeFile } from '../src/lib/pdf';

const voce = (giorno: string, id: string, grammi: number): Voce => {
  const a = ALIMENTI.find((x) => x.id === id)!;
  return { id: 1, giorno, pasto: 'pranzo', alimentoId: a.id, nome: a.nome, grammi, stimato: false, per100g: a.per100g, fonte: 'CREA', testoOriginale: '', creatoIl: '' };
};

describe('PDF per il nutrizionista', () => {
  it('nome del file con le date', () => {
    expect(nomeFile(giorniDellaSettimana('2026-12-15'))).toBe('NutriTrack 14-20 dicembre 2026.pdf');
    expect(nomeFile(giorniDellaSettimana('2027-01-01'))).toBe('NutriTrack 28 dicembre-3 gennaio 2027.pdf');
    expect(nomeFile(['2026-12-22'])).toBe('NutriTrack 22 dicembre 2026.pdf');
  });

  it('crea un vero PDF per una settimana con giorni vuoti', async () => {
    const giorni = giorniDellaSettimana('2026-12-15').map((g, i) => ({
      giorno: g,
      voci: i === 1 ? [] : [voce(g, 'pasta-cruda', 80), voce(g, 'petto-pollo-crudo', 150)],
      acquaMl: i === 1 ? 0 : 1800,
    }));
    const file = await creaPdf({ giorni, impostazioni: IMPOSTAZIONI_INIZIALI, alimenti: ALIMENTI, nome: 'Prova' });
    expect(file.type).toBe('application/pdf');
    expect(file.name).toBe('NutriTrack 14-20 dicembre 2026.pdf');
    const inizio = new TextDecoder().decode(new Uint8Array(await file.arrayBuffer()).slice(0, 5));
    expect(inizio).toBe('%PDF-');
    expect(file.size).toBeGreaterThan(5000);
  });
});
