// Scheda PDF da mandare al nutrizionista (WhatsApp, mail…).
// Le librerie si caricano solo quando serve, così l'app resta leggera.
import { dayKeyToDate, giornoEData } from './date';
import type { Impostazioni, Voce } from './db/db';
import type { Alimento } from './foods/types';
import { NUTRIENTI_HOME, arrotonda, calcolaTotali, type ChiaveHome } from './nutrients';
import { esitoObiettivo, nomeEPeso, riepilogoPasti, valoreVoce } from './resoconto';
import { LIVELLI_SUSHI, esitoConStime } from './stime';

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

const SIGLE = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
const VERDE: [number, number, number] = [31, 158, 116];
const ROSSO: [number, number, number] = [212, 84, 127];
const GRIGIO: [number, number, number] = [120, 120, 120];
const ARANCIONE: [number, number, number] = [232, 137, 43];

const dataLunga = (k: string) =>
  new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }).format(dayKeyToDate(k));
const litri = (ml: number) => (ml / 1000).toLocaleString('it-IT', { maximumFractionDigits: 2 });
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
  const imp = d.impostazioni;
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

  // ---- 1. obiettivi ----
  const totali = d.giorni.map((g) => calcolaTotali(g.voci));
  const vuoto = d.giorni.map((g) => g.voci.length === 0 && g.acquaMl === 0);
  const conOb = NUTRIENTI_HOME.filter((n) => esitoObiettivo(0, imp.obiettivi[n.key], n.unita, true) !== null);
  type Segno = 'si' | 'no' | 'forse' | 'vuoto';
  const segni: Segno[][] = [];
  const conStime = d.giorni.some((g) => g.voci.some((v) => v.stima));
  const righeOb = conOb.map((n) => {
    const ob = imp.obiettivi[n.key];
    const s = d.giorni.map((g, i): Segno => {
      if (vuoto[i]) return 'vuoto';
      const e = esitoConStime(g.voci, totali[i]![n.key].valore, n.key, ob, n.unita, true)!;
      return e.incerto ? 'forse' : e.ok ? 'si' : 'no';
    });
    segni.push(s);
    const pieni = s.filter((x) => x !== 'vuoto');
    return [`${n.label} (${ob.tipo === 'min' ? 'almeno' : 'max'} ${arrotonda(ob.valore ?? 0)} ${n.unita})`, ...s.map(() => ''), `${pieni.filter((x) => x === 'si').length}/${pieni.length}`];
  });
  if (imp.acqua.inHome) {
    const s = d.giorni.map((g, i): Segno => (vuoto[i] ? 'vuoto' : g.acquaMl >= imp.acqua.obiettivoMl ? 'si' : 'no'));
    segni.push(s);
    const pieni = s.filter((x) => x !== 'vuoto');
    righeOb.push([`Acqua (almeno ${litri(imp.acqua.obiettivoMl)} L)`, ...s.map(() => ''), `${pieni.filter((x) => x === 'si').length}/${pieni.length}`]);
  }
  if (righeOb.length) {
    titolo('Obiettivi');
    autoTable(doc, {
      startY: y,
      margin: { left: margine, right: margine },
      head: [['', ...d.giorni.map((g) => `${settimana ? SIGLE[(dayKeyToDate(g.giorno).getDay() + 6) % 7] + ' ' : ''}${Number(g.giorno.slice(8))}`), 'Raggiunto']],
      body: righeOb,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 1.8, halign: 'center' },
      headStyles: { fillColor: [240, 240, 240], textColor: 40 },
      columnStyles: { 0: { halign: 'left', cellWidth: 62 } },
      // ✓ ✗ – disegnati a mano: i caratteri standard del PDF non li hanno
      didDrawCell: (c) => {
        if (c.section !== 'body' || c.column.index === 0 || c.column.index > d.giorni.length) return;
        const s = segni[c.row.index]?.[c.column.index - 1];
        const cx = c.cell.x + c.cell.width / 2, cy = c.cell.y + c.cell.height / 2;
        doc.setLineWidth(0.6);
        if (s === 'si') {
          doc.setDrawColor(...VERDE).line(cx - 1.6, cy, cx - 0.4, cy + 1.3).line(cx - 0.4, cy + 1.3, cx + 1.8, cy - 1.4);
        } else if (s === 'no') {
          doc.setDrawColor(...ROSSO).line(cx - 1.3, cy - 1.3, cx + 1.3, cy + 1.3).line(cx - 1.3, cy + 1.3, cx + 1.3, cy - 1.3);
        } else if (s === 'forse') {
          doc.setTextColor(...ARANCIONE).setFontSize(11).text('~', cx, cy + 1.3, { align: 'center' });
          doc.setTextColor(0);
        } else {
          doc.setDrawColor(...GRIGIO).line(cx - 1, cy, cx + 1, cy);
        }
        doc.setDrawColor(0).setLineWidth(0.2);
      },
    });
    dopo();
    doc.setFontSize(7.5).setTextColor(...GRIGIO);
    doc.text(
      'Segno verde: obiettivo raggiunto. Croce rossa: mancato o superato. Trattino: niente segnato quel giorno.' +
        (conStime ? ' ~ arancione: dipende dalla stima del sushi.' : ''),
      margine, y - 4,
    );
    doc.setTextColor(0);
    y += 2;
  }

  // ---- 2. totali giorno per giorno (niente medie: solo i numeri di ogni giorno) ----
  const colonne: ChiaveHome[] = ['kcal', 'proteine', 'carboidrati', 'grassi', 'fibra', 'zuccheri', 'sale'];
  const etichetta = (k: ChiaveHome) => {
    const n = NUTRIENTI_HOME.find((x) => x.key === k)!;
    return `${n.label}\n(${n.unita})`;
  };
  titolo(settimana ? 'Totali di ogni giorno' : 'Totali del giorno');
  autoTable(doc, {
    startY: y,
    margin: { left: margine, right: margine },
    head: [['Giorno', ...colonne.map(etichetta), 'Acqua\n(L)']],
    body: d.giorni.map((g, i) =>
      vuoto[i]
        ? [pulisci(giornoEData(g.giorno)), { content: 'niente segnato', colSpan: colonne.length + 1, styles: { halign: 'center', textColor: GRIGIO } }]
        : [
            pulisci(giornoEData(g.giorno)),
            ...colonne.map((k) => (g.voci.some((v) => v.stima) ? '~' : '') + (totali[i]![k].parziale ? '>= ' : '') + num(totali[i]![k].valore)),
            litri(g.acquaMl),
          ],
    ),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 1.6, halign: 'right' },
    headStyles: { fillColor: [240, 240, 240], textColor: 40, halign: 'center' },
    columnStyles: { 0: { halign: 'left', cellWidth: 30 } },
  });
  dopo();

  // ---- 3. cosa ha mangiato, giorno per giorno ----
  const dettaglio: ChiaveHome[] = ['kcal', 'proteine', 'carboidrati', 'grassi'];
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
        ...dettaglio.map((k) => ({ content: num(tp[k].valore), styles: { fontStyle: 'bold' } })),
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
    autoTable(doc, {
      startY: y,
      margin: { left: margine, right: margine },
      head: [['Pasto / alimento', 'Quantità', 'kcal', 'Proteine (g)', 'Carboidrati (g)', 'Grassi (g)']],
      body: corpo,
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 1.4 },
      headStyles: { fillColor: [232, 137, 43], textColor: 255 },
      columnStyles: { 1: { halign: 'right', cellWidth: 30 }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    });
    dopo();
  }

  // ---- fonti e avvertenze, in fondo ----
  const fonti = [...new Set(d.giorni.flatMap((g) => g.voci.map((v) => v.fonte)))];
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
    `Alimenti di questo periodo: ${fonti.join('; ')}.`,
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
