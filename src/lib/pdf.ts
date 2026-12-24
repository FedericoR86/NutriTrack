// Scheda PDF da mandare al nutrizionista (WhatsApp, mail…).
// Le librerie si caricano solo quando serve, così l'app resta leggera.
import { dayKeyToDate, giornoEData } from './date';
import type { Impostazioni, Voce } from './db/db';
import type { Alimento } from './foods/types';
import { arrotonda, calcolaTotali, type ChiaveHome } from './nutrients';
import { nomeEPeso, riepilogoPasti, valoreVoce } from './resoconto';
import { LIVELLI_SUSHI } from './stime';

export interface GiornoPdf {
  giorno: string;
  voci: Voce[];
  acquaMl: number;
}

export interface DatiPdf {
  giorni: GiornoPdf[];
  impostazioni: Impostazioni;
  alimenti: Pick<Alimento, 'id' | 'base' | 'stato' | 'fonte'>[];
  /** facoltativo: il nome scritto da chi condivide */
  nome?: string;
  creatoIl?: Date;
}

const GRIGIO: [number, number, number] = [120, 120, 120];

const dataLunga = (k: string) =>
  new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).format(dayKeyToDate(k));
const num = (x: number | null) => (x === null ? 'n.d.' : arrotonda(x));
/** jsPDF con i caratteri standard non ha alcuni simboli: li sostituisco con equivalenti semplici */
const pulisci = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...');

/** Titolo del file: "NutriTrack 14-20 dicembre 2026.pdf" */
export function nomeFile(giorni: string[]): string {
  const p = dayKeyToDate(giorni[0]!), u = dayKeyToDate(giorni[giorni.length - 1]!);
  const mese = (d: Date) => new Intl.DateTimeFormat('it-IT', { month: 'long' }).format(d);
  const date = giorni.length === 1
    ? `${p.getDate()} ${mese(p)} ${p.getFullYear()}`
    : mese(p) === mese(u)
      ? `${p.getDate()}-${u.getDate()} ${mese(u)} ${u.getFullYear()}`
      : `${p.getDate()} ${mese(p)}-${u.getDate()} ${mese(u)} ${u.getFullYear()}`;
  return `NutriTrack ${date}.pdf`;
}

/** Crea il PDF e lo restituisce come file pronto da condividere. */
export async function creaPdf(d: DatiPdf): Promise<File> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const margine = 14;
  const larghezza = doc.internal.pageSize.getWidth();
  const chiavi = d.giorni.map((g) => g.giorno);
  const settimana = d.giorni.length > 1;
  const conDati = d.giorni.filter((g) => g.voci.length > 0 || g.acquaMl > 0);

  // ---- intestazione ----
  doc.setFont('helvetica', 'bold').setFontSize(16).text('NutriTrack - Diario alimentare', margine, 18);
  doc.setFont('helvetica', 'normal').setFontSize(11);
  const periodo = settimana
    ? `Settimana dal ${giornoEData(chiavi[0]!).toLowerCase()} al ${giornoEData(chiavi.at(-1)!).toLowerCase()} ${dataLunga(chiavi.at(-1)!).replace(/^\d+ /, '')}`
    : `${giornoEData(chiavi[0]!)} ${dataLunga(chiavi[0]!).replace(/^\d+ /, '')}`;
  doc.text(pulisci(periodo), margine, 25);
  let y = 31;
  if (d.nome?.trim()) {
    doc.text(pulisci(`Nome: ${d.nome.trim()}`), margine, y);
    y += 6;
  }
  doc.setFontSize(8).setTextColor(...GRIGIO);
  doc.text(
    `Creato con NutriTrack il ${(d.creatoIl ?? new Date()).toLocaleDateString('it-IT')}. Giorni con dati: ${conDati.length} su ${d.giorni.length}.`,
    margine, y,
  );
  doc.setTextColor(0);
  y += 6;

  const titolo = (t: string) => {
    if (y > 260) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold').setFontSize(12).text(pulisci(t), margine, y);
    doc.setFont('helvetica', 'normal');
    y += 3;
  };
  const dopo = () => {
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  };

  // (Obiettivi e totali di ogni giorno tolti su richiesta: il nutrizionista guarda il dettaglio dei giorni)
  const conStime = d.giorni.some((g) => g.voci.some((v) => v.stima));

  // ---- cosa ha mangiato, giorno per giorno ----
  // con il sale: così si vede anche quello aggiunto a parte (es. negli Extra) e quello già contenuto nei cibi
  const dettaglio: ChiaveHome[] = ['kcal', 'proteine', 'carboidrati', 'grassi', 'sale'];
  for (const g of d.giorni) {
    if (g.voci.length === 0) continue;
    titolo(`${giornoEData(g.giorno)} ${dataLunga(g.giorno).replace(/^\d+ /, '')}`);
    const corpo: (string | { content: string; colSpan?: number; styles?: object })[][] = [];
    for (const p of riepilogoPasti(g.voci, 'kcal')) {
      if (p.voci.length === 0) continue;
      const tp = calcolaTotali(p.voci);
      corpo.push([
        { content: p.label, styles: { fontStyle: 'bold' } },
        '',
        // ">=" se a qualche alimento del pasto manca il dato (es. sale del latte): il totale è un minimo
        ...dettaglio.map((k) => ({ content: (tp[k].parziale ? '>= ' : '') + num(tp[k].valore), styles: { fontStyle: 'bold' } })),
      ]);
      for (const v of p.voci) {
        if (v.stima) {
          const l = LIVELLI_SUSHI.find((x) => x.key === v.stima!.livello)!;
          const r = (k: ChiaveHome) => `~${num(valoreVoce(v, k))}\n(${arrotonda(v.stima!.min[k])}-${arrotonda(v.stima!.max[k])})`;
          corpo.push([
            `   Sushi (${l.nome}), stima\n   ${v.stima.soia ? 'con' : 'senza'} salsa di soia`,
            `${v.stima.pezzi[0]}-${v.stima.pezzi[1]} pezzi`,
            ...dettaglio.map(r),
          ]);
          continue;
        }
        const a = d.alimenti.find((x) => x.id === v.alimentoId);
        const { nome, primaDellaCottura } = nomeEPeso(v.nome, a, d.alimenti);
        const peso = v.ml != null ? `${arrotonda(v.ml)} ml` : `${arrotonda(v.grammi)} g${primaDellaCottura ? '\nprima della cottura' : ''}`;
        corpo.push(['   ' + pulisci(nome), peso, ...dettaglio.map((k) => num(valoreVoce(v, k)))]);
      }
    }
    // stesse larghezze in tutti i giorni, numeri e intestazioni allineati a destra nella stessa colonna
    const destra = (content: string) => ({ content, styles: { halign: 'right' as const } });
    autoTable(doc, {
      startY: y,
      margin: { left: margine, right: margine },
      head: [['Pasto / alimento', destra('Quantità'), destra('kcal'), destra('Proteine (g)'), destra('Carboidrati (g)'), destra('Grassi (g)'), destra('Sale (g)')]],
      body: corpo,
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 1.4, valign: 'top' },
      headStyles: { fillColor: [232, 137, 43], textColor: 255 },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { halign: 'right', cellWidth: 29 },
        2: { halign: 'right', cellWidth: 14 },
        3: { halign: 'right', cellWidth: 20 },
        4: { halign: 'right', cellWidth: 24 },
        5: { halign: 'right', cellWidth: 18 },
        6: { halign: 'right', cellWidth: 16 },
      },
    });
    dopo();
  }

  // ---- fonti e avvertenze, in fondo ----
  titolo('Note');
  doc.setFontSize(7.5).setTextColor(...GRIGIO);
  const note = [
    "Valori calcolati dall'app NutriTrack sulle quantità scritte dall'utente; non sostituiscono la valutazione di un professionista.",
    '"prima della cottura": il peso e i valori sono quelli dell\'alimento crudo, come nelle tabelle di composizione. "n.d.": dato non disponibile nella fonte. ">=": almeno, perché per qualche alimento manca il dato.',
    'Fonti: CREA - Centro di ricerca Alimenti e Nutrizione, Tabelle di composizione degli alimenti (CC-BY 3.0); USDA FoodData Central; Open Food Facts (ODbL) per i prodotti con codice a barre.',
    ...(conStime
      ? [
          `Sushi a stima: chi scrive sceglie "${LIVELLI_SUSHI.map((l) => `${l.nome}" (${l.pezzi[0]}-${l.pezzi[1]} pezzi)`).join(', "')}; il numero di pezzi è una regola dell'app, non una misura. ` +
            'Minimo = pochi pezzi del tipo più leggero (hosomaki di verdure, 22 g); massimo = tanti pezzi del tipo più pesante (nigiri di anguilla, 35 g); ' +
            'salsa di soia 2 g a pezzo se indicata. Nei totali conta il valore di mezzo (~); tra parentesi minimo e massimo. ' +
            'USDA non ha uramaki con formaggio o fritti: con quelli il massimo reale può essere più alto.',
        ]
      : []),
    // (elenco "Alimenti di questo periodo" con i codici tolto su richiesta: resta la citazione generale delle fonti)
  ].map(pulisci);
  for (const r of note) {
    const righe = doc.splitTextToSize(r, larghezza - 2 * margine) as string[];
    if (y + righe.length * 3.4 > 285) {
      doc.addPage();
      y = 18;
    }
    doc.text(righe, margine, y);
    y += righe.length * 3.4 + 1.5;
  }

  // numeri di pagina
  const pagine = doc.getNumberOfPages();
  for (let i = 1; i <= pagine; i++) {
    doc.setPage(i).setFontSize(7.5).setTextColor(...GRIGIO);
    doc.text(`Pagina ${i} di ${pagine}`, larghezza - margine, 290, { align: 'right' });
  }

  return new File([doc.output('blob')], nomeFile(chiavi), { type: 'application/pdf' });
}

/**
 * Apre la finestra di condivisione del telefono (WhatsApp, Mail, Salva in File…).
 * Se il browser non sa condividere file, scarica il PDF.
 */
export async function condividiFile(file: File): Promise<'condiviso' | 'scaricato' | 'annullato'> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return 'condiviso';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'annullato';
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'scaricato';
}
