// Quando si apre una tendina in fondo allo schermo, fa scorrere la pagina
// quanto basta per vederla intera sopra la barra in basso (senza nascondere il titolo in alto).

const SPAZIO = 12;

/** Quanto scorrere (in px) per mostrare il blocco: 0 se è già tutto visibile. */
export function quantoScorrere(alto: number, basso: number, altezzaSchermo: number, barraSotto: number): number {
  const limite = altezzaSchermo - barraSotto - SPAZIO;
  if (basso <= limite) return 0;
  // se il blocco è più alto dello schermo, mi fermo quando il suo titolo arriva in cima
  return Math.max(0, Math.min(basso - limite, alto - SPAZIO));
}

/**
 * Azione Svelte: `<div use:inVista={'.pasto'}>`.
 * Il parametro è il contenitore da mostrare intero (es. il pasto con il suo titolo); senza, l'elemento stesso.
 */
export function inVista(node: HTMLElement, contenitore?: string) {
  requestAnimationFrame(() => {
    const blocco = (contenitore && node.closest<HTMLElement>(contenitore)) || node;
    const r = blocco.getBoundingClientRect();
    const barra = document.querySelector('nav.schede')?.getBoundingClientRect().height ?? 0;
    const delta = quantoScorrere(r.top, r.bottom, window.innerHeight, barra);
    if (delta > 0) {
      const lento = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollBy({ top: delta, behavior: lento ? 'smooth' : 'auto' });
    }
  });
}
