// Tieni premuto un elemento e trascinalo dove si può lasciare.
// Si usa per spostare un alimento su un altro pasto (Diario) e per mettere un prodotto salvato
// nella casella "Alimento" (Calcola).
// - Il trascinamento parte solo dopo una pressione ferma (TEMPO_MS): se il dito si muove prima, è uno scorrimento normale.
// - Durante il trascinamento la pagina non scorre col dito; vicino ai bordi scorre da sola.
// - I punti dove si può lasciare hanno un attributo data-…: data-pasto="pranzo" (default) oppure quello scelto in `attributo`.

const TEMPO_MS = 350;
const TOLLERANZA_PX = 10;
const BORDO_PX = 90;

export interface OpzioniTrascina {
  /** testo mostrato sotto il dito mentre si trascina */
  nome: string;
  /** attributo dei punti dove si può lasciare, senza "data-" (default "pasto") */
  attributo?: string;
  /** valore del punto di partenza: lì non si lascia (per i pasti: il pasto attuale) */
  da?: string;
  /** chiamata con il valore dell'attributo del punto dove si è lasciato */
  onLascia: (valore: string) => void;
}

export function trascina(node: HTMLElement, opzioni: OpzioniTrascina) {
  let opz = opzioni;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inizio = { x: 0, y: 0 };
  let ultimo = { x: 0, y: 0 };
  let attivo = false;
  let fantasma: HTMLElement | null = null;
  let sopra: HTMLElement | null = null;
  let scorri = 0;
  let idPuntatore = -1;

  const attr = () => `data-${opz.attributo ?? 'pasto'}`;
  const bersaglio = (x: number, y: number) =>
    (document.elementFromPoint(x, y)?.closest(`[${attr()}]`) as HTMLElement | null) ?? null;

  function evidenzia(el: HTMLElement | null) {
    if (el === sopra) return;
    sopra?.classList.remove('lascia-qui');
    sopra = el && el.getAttribute(attr()) !== opz.da ? el : null;
    sopra?.classList.add('lascia-qui');
  }

  function muovi(x: number, y: number) {
    ultimo = { x, y };
    if (fantasma) fantasma.style.transform = `translate(${x}px, ${y}px) translate(-50%, -120%)`;
    evidenzia(bersaglio(x, y));
  }

  function bordo() {
    if (!attivo) return;
    const h = window.innerHeight;
    const v = ultimo.y < BORDO_PX ? -12 : ultimo.y > h - BORDO_PX - 70 ? 12 : 0; // 70: barra in basso
    if (v) {
      window.scrollBy(0, v);
      evidenzia(bersaglio(ultimo.x, ultimo.y));
    }
    scorri = requestAnimationFrame(bordo);
  }

  function parti() {
    attivo = true;
    navigator.vibrate?.(15);
    node.classList.add('trascinata');
    document.body.classList.add('trascinando');
    fantasma = document.createElement('div');
    fantasma.className = 'fantasma-trascina';
    fantasma.textContent = opz.nome;
    document.body.append(fantasma);
    muovi(ultimo.x, ultimo.y);
    scorri = requestAnimationFrame(bordo);
  }

  function fine(lascia: boolean) {
    if (timer) clearTimeout(timer);
    timer = null;
    if (attivo) {
      const p = sopra?.getAttribute(attr()) ?? undefined;
      cancelAnimationFrame(scorri);
      fantasma?.remove();
      fantasma = null;
      evidenzia(null);
      node.classList.remove('trascinata');
      document.body.classList.remove('trascinando');
      attivo = false;
      if (lascia && p !== undefined && p !== opz.da) opz.onLascia(p);
    }
    idPuntatore = -1;
  }

  function giu(e: PointerEvent) {
    if (e.button !== 0) return;
    // dentro i campi e i pulsanti della riga il tocco resta normale
    if ((e.target as HTMLElement).closest('input, button, label')) return;
    idPuntatore = e.pointerId;
    inizio = ultimo = { x: e.clientX, y: e.clientY };
    timer = setTimeout(parti, TEMPO_MS);
  }
  function sposta(e: PointerEvent) {
    if (e.pointerId !== idPuntatore) return;
    if (!attivo) {
      if (Math.hypot(e.clientX - inizio.x, e.clientY - inizio.y) > TOLLERANZA_PX) fine(false); // sta scorrendo
      return;
    }
    e.preventDefault();
    muovi(e.clientX, e.clientY);
  }
  const su = (e: PointerEvent) => e.pointerId === idPuntatore && fine(true);
  const annulla = (e: PointerEvent) => e.pointerId === idPuntatore && fine(false);
  // sul telefono: mentre si trascina la pagina non deve scorrere col dito
  const bloccaScorrimento = (e: TouchEvent) => attivo && e.preventDefault();
  // tenere premuto non deve aprire il menu del browser o selezionare il testo
  const niente = (e: Event) => (timer || attivo) && e.preventDefault();

  node.addEventListener('pointerdown', giu);
  window.addEventListener('pointermove', sposta, { passive: false });
  window.addEventListener('pointerup', su);
  window.addEventListener('pointercancel', annulla);
  node.addEventListener('touchmove', bloccaScorrimento, { passive: false });
  node.addEventListener('contextmenu', niente);

  return {
    update(nuove: OpzioniTrascina) {
      opz = nuove;
    },
    destroy() {
      fine(false);
      node.removeEventListener('pointerdown', giu);
      window.removeEventListener('pointermove', sposta);
      window.removeEventListener('pointerup', su);
      window.removeEventListener('pointercancel', annulla);
      node.removeEventListener('touchmove', bloccaScorrimento);
      node.removeEventListener('contextmenu', niente);
    },
  };
}
