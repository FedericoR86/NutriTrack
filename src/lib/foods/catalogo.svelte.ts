/**
 * Elenco completo degli alimenti cercabili: "I miei prodotti" (salvati sul telefono) + archivio.
 * I prodotti salvati vengono prima: a parità di punteggio nella ricerca vince quello che hai scansionato.
 */
import type { NutriDB, Prodotto } from '../db/db';
import { ALIMENTI } from './index';
import type { Alimento } from './types';

let prodotti = $state.raw<Prodotto[]>([]);
let elenco = $state.raw<Alimento[]>(ALIMENTI);

function imposta(nuovi: Prodotto[]) {
  prodotti = [...nuovi].sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  elenco = [...prodotti, ...ALIMENTI];
}

/** Tutti gli alimenti: da usare al posto di ALIMENTI nella ricerca e nel riconoscimento delle frasi. */
export const tuttiAlimenti = () => elenco;
export const mieiProdotti = () => prodotti;

export async function caricaProdotti(db: NutriDB): Promise<void> {
  imposta(await db.prodotti.toArray());
}

/** Salva (o aggiorna) un prodotto. */
export async function salvaProdotto(db: NutriDB, p: Prodotto): Promise<void> {
  await db.prodotti.put($state.snapshot(p) as Prodotto);
  await caricaProdotti(db);
}

export async function eliminaProdotto(db: NutriDB, id: string): Promise<void> {
  await db.prodotti.delete(id);
  await caricaProdotti(db);
}
