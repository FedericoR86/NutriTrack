// Sul telefono il tasto "Avanti"/"Invio" della tastiera può spostare il cursore nella casella successiva
// della pagina (es. dagli obiettivi all'acqua) senza passare dai controlli della pagina.
// Questa azione fa sì che una casella si attivi solo se la si tocca: se il cursore ci arriva da un'altra
// casella senza un tocco, viene tolto e la tastiera si chiude.

/** quanto tempo (ms) dopo un tocco una casella può ricevere il cursore */
const DOPO_TOCCO = 800;
let ultimoTocco = 0;
let inAscolto = false;

/** true se il cursore arriva da un'altra casella senza che l'utente abbia toccato lo schermo */
export function arrivoDaTastiera(ora: number, tocco: number, daAltraCasella: boolean): boolean {
  return daAltraCasella && ora - tocco > DOPO_TOCCO;
}

const eCasella = (el: EventTarget | null) =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;

/** Azione Svelte: `<input use:soloAlTocco>` */
export function soloAlTocco(node: HTMLElement) {
  if (!inAscolto) {
    inAscolto = true;
    addEventListener('pointerdown', () => (ultimoTocco = Date.now()), { capture: true });
  }
  // solo su schermi touch: con mouse e tastiera del computer il tasto Tab deve continuare a funzionare
  const touch = matchMedia('(pointer: coarse)').matches;
  function entra(e: FocusEvent) {
    if (touch && arrivoDaTastiera(Date.now(), ultimoTocco, eCasella(e.relatedTarget))) node.blur();
  }
  node.addEventListener('focus', entra);
  return { destroy: () => node.removeEventListener('focus', entra) };
}
