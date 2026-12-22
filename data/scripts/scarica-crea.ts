/**
 * Scarica, una alla volta e con una pausa fra l'una e l'altra, le schede delle
 * Tabelle di composizione degli alimenti CREA (aggiornamento 2019) da alimentinutrizione.it.
 * Licenza: il sito chiede di citare la fonte (vedi la Prefazione); crea.gov.it/note-legali: CC-BY 3.0.
 *
 * Le pagine vanno in ../crea-raw (FUORI dal repository, come i file USDA): nel repository
 * finiscono solo i valori estratti, con la citazione. Il programma riparte da dove si era
 * fermato: le schede già scaricate non vengono richieste di nuovo.
 *
 * Uso: node data/scripts/scarica-crea.ts
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://www.alimentinutrizione.it';
const ELENCO = `${BASE}/tabelle-nutrizionali/ricerca-per-ordine-alfabetico`;
const PAUSA_MS = 1500;
const dir = join(import.meta.dirname, '..', '..', '..', 'crea-raw');
mkdirSync(dir, { recursive: true });

const attendi = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function scarica(url: string): Promise<string> {
  for (let tentativo = 1; ; tentativo++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'NutriTrack-dati/1.0 (uso personale, una richiesta ogni 1,5 s)' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (tentativo >= 3) throw e;
      await attendi(10_000);
    }
  }
}

const elenco = await scarica(ELENCO);
writeFileSync(join(dir, '_elenco.html'), elenco);
const codici = [...new Set([...elenco.matchAll(/href="\/tabelle-nutrizionali\/([A-Z0-9]+)"/g)].map((m) => m[1]!))];
console.log(`${codici.length} schede nell'elenco`);

let nuove = 0;
for (const [i, c] of codici.entries()) {
  const file = join(dir, `${c}.html`);
  if (existsSync(file)) continue;
  await attendi(PAUSA_MS);
  try {
    writeFileSync(file, await scarica(`${BASE}/tabelle-nutrizionali/${c}`));
    nuove++;
  } catch (e) {
    console.error(`${c}: ${e instanceof Error ? e.message : e}`);
  }
  if ((i + 1) % 50 === 0) console.log(`${i + 1}/${codici.length}`);
}
console.log(`Fatto: ${nuove} schede nuove in ${dir}`);
