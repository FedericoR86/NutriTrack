/**
 * Estrae dalle schede CREA scaricate (../crea-raw, vedi scarica-crea.ts) i valori che usa l'app
 * e li scrive in data/crea.json. Nessun valore scritto a mano.
 *
 * Simboli CREA (pagina "Simboli - Abbreviazioni - Sinonimi"): "0" = nutriente assente,
 * "tr" = presente in tracce (lo contiamo 0). Riga assente o vuota = sconosciuto (null).
 *
 * Uso: node data/scripts/estrai-crea.ts
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const dir = join(root, '..', 'crea-raw');

/** Riga CREA → campo dell'app. Carboidrati = "disponibili" (senza fibra, come le etichette italiane). */
const RIGHE = {
  kcal: 'Energia (kcal)',
  proteine: 'Proteine (g)',
  carboidrati: 'Carboidrati disponibili (g)',
  zuccheri: 'Zuccheri solubili (g)',
  grassi: 'Lipidi (g)',
  fibra: 'Fibra totale (g)',
  sodio: 'Sodio (mg)',
} as const;

export interface SchedaCrea {
  codice: string;
  nome: string;
  categoria: string;
  nomeInglese: string;
  /** "Parte Edibile" in percentuale */
  parteEdibile: number | null;
  /** porzione standard CREA in grammi */
  porzione: number | null;
  per100g: Record<keyof typeof RIGHE, number | null>;
  url: string;
}

const decodifica = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

function numero(testo: string): number | null {
  const t = testo.trim().toLowerCase();
  if (t === '') return null;
  if (t === 'tr') return 0;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const errori: string[] = [];
const schede: SchedaCrea[] = [];
for (const file of readdirSync(dir).filter((f) => /^[A-Z0-9]+\.html$/.test(f)).sort()) {
  const codice = file.replace('.html', '');
  const html = readFileSync(join(dir, file), 'utf8');
  const info = (etichetta: string) => {
    const m = new RegExp(`<tr><td>${etichetta}</td><td>(.*?)</td></tr>`).exec(html);
    return m ? decodifica(m[1]!) : '';
  };
  const titolo = /<h1[^>]*itemprop="name"[^>]*>([\s\S]*?)<meta/.exec(html);
  const nome = titolo ? decodifica(titolo[1]!) : '';
  if (!nome) {
    errori.push(`${codice}: nome non trovato`);
    continue;
  }
  if (info('Codice Alimento') !== codice) errori.push(`${codice}: il codice nella pagina è "${info('Codice Alimento')}"`);

  const per100g = {} as SchedaCrea['per100g'];
  for (const [k, etichetta] of Object.entries(RIGHE) as [keyof typeof RIGHE, string][]) {
    const re = new RegExp(`<td width="250">${etichetta.replace(/[()]/g, '\\$&')}</td><td>[^<]*</td><td>(.*?)</td>`);
    const m = re.exec(html);
    per100g[k] = m ? numero(decodifica(m[1]!)) : null;
  }
  const porz = /^(\d+(?:[.,]\d+)?)\s*g$/.exec(info('Porzione'));
  const edib = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(info('Parte Edibile'));
  schede.push({
    codice,
    nome,
    categoria: info('Categoria'),
    nomeInglese: info('English Name'),
    parteEdibile: edib ? Number(edib[1]!.replace(',', '.')) : null,
    porzione: porz ? Number(porz[1]!.replace(',', '.')) : null,
    per100g,
    url: `https://www.alimentinutrizione.it/tabelle-nutrizionali/${codice}`,
  });
}

const senzaKcal = schede.filter((s) => s.per100g.kcal === null || s.per100g.proteine === null);
writeFileSync(
  join(root, 'data', 'crea.json'),
  JSON.stringify(
    {
      fonte:
        'Tabelle di composizione degli alimenti, Aggiornamento 2019 – Website a cura di L. Marletta e E. Camilli. CREA Centro di ricerca Alimenti e Nutrizione. https://www.alimentinutrizione.it',
      licenza: 'Uso consentito citando la fonte (Prefazione del sito; crea.gov.it/note-legali: CC-BY 3.0)',
      nota: 'Estratto automaticamente da data/scripts/estrai-crea.ts. "tr" (tracce) = 0; dato assente = null.',
      schede,
    },
    null,
    1,
  ) + '\n',
);
console.log(`${schede.length} schede estratte in data/crea.json; senza kcal o proteine: ${senzaKcal.length}`);
for (const k of Object.keys(RIGHE)) {
  console.log(`  ${k}: sconosciuto in ${schede.filter((s) => s.per100g[k as keyof typeof RIGHE] === null).length}`);
}
if (errori.length) {
  console.error(errori.join('\n'));
  process.exit(1);
}
