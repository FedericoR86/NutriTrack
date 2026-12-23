// Quando si tocca una casella e si apre la tastiera del telefono, fa scorrere la pagina
// finché anche il tasto di conferma è visibile sopra la tastiera.

const SPAZIO = 12;

/**
 * Quanto scorrere (in px) per portare il tasto sopra la tastiera: 0 se si vede già.
 * Se casella e tasto non ci stanno insieme, vince la casella: si ferma quando arriva in cima.
 */
export function scorriPerTasto(campoAlto: number, tastoBasso: number, visibileAlto: number, visibileBasso: number): number {
  return Math.max(0, Math.min(tastoBasso + SPAZIO - visibileBasso, campoAlto - SPAZIO - visibileAlto));
}

// Spazio aggiunto in fondo alla pagina mentre la tastiera è aperta: senza, una pagina corta non può scorrere.
let togliSpazio: ReturnType<typeof setTimeout> | undefined;

/** Azione Svelte sulla casella: `<input use:sopraTastiera={'.salva'}>` (il parametro è il tasto da mostrare). */
export function sopraTastiera(node: HTMLElement, tasto: string) {
  const vv = window.visualViewport;
  if (!vv) return;
  let attesa: ReturnType<typeof setTimeout> | undefined;

  function allinea() {
    const bottone = document.querySelector<HTMLElement>(tasto);
    if (!bottone || document.activeElement !== node || vv!.scale > 1.01) return;
    const tastiera = Math.max(0, window.innerHeight - vv!.height);
    document.body.style.paddingBottom = tastiera > 0 ? `${tastiera}px` : '';
    const delta = scorriPerTasto(
      node.getBoundingClientRect().top,
      bottone.getBoundingClientRect().bottom,
      vv!.offsetTop,
      vv!.offsetTop + vv!.height,
    );
    if (delta > 0) window.scrollBy(0, delta);
  }
  // la tastiera si apre con un'animazione: aspetto che si fermi
  const fraPoco = (ms: number) => {
    clearTimeout(attesa);
    attesa = setTimeout(allinea, ms);
  };
  const ridimensiona = () => fraPoco(120);
  // scrivendo compare la riga con le calorie e il tasto si sposta più giù
  const scrive = () => fraPoco(50);
  function entra() {
    clearTimeout(togliSpazio);
    vv!.addEventListener('resize', ridimensiona);
    fraPoco(350);
  }
  function esce() {
    clearTimeout(attesa);
    vv!.removeEventListener('resize', ridimensiona);
    // non subito: se si sta toccando il tasto verde, la pagina non deve muoversi sotto il dito
    togliSpazio = setTimeout(() => (document.body.style.paddingBottom = ''), 500);
  }

  node.addEventListener('focus', entra);
  node.addEventListener('blur', esce);
  node.addEventListener('input', scrive);
  return {
    destroy() {
      esce();
      node.removeEventListener('focus', entra);
      node.removeEventListener('blur', esce);
      node.removeEventListener('input', scrive);
    },
  };
}
