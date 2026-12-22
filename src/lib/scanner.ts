/**
 * Lettura dei codici a barre dalle immagini della fotocamera.
 * Android (Chrome) ha già un lettore nel browser (BarcodeDetector); iPhone no: lì si usa la libreria
 * barcode-detector / zxing-wasm (licenza MIT), caricata solo quando serve e servita dall'app stessa,
 * senza chiamare siti esterni.
 */

/** formati dei prodotti in negozio */
const FORMATI = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const;

export interface Lettore {
  /** codice letto nell'immagine, o null */
  leggi(sorgente: HTMLVideoElement): Promise<string | null>;
  tipo: 'browser' | 'libreria';
}

interface DetectorLike {
  detect(s: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

/** Controllo della cifra finale dei codici EAN/UPC: scarta le letture sbagliate. */
export function cifraControlloValida(codice: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(codice)) return false;
  const cifre = [...codice].map(Number);
  const controllo = cifre.pop()!;
  const somma = cifre.reverse().reduce((s, c, i) => s + c * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (somma % 10)) % 10 === controllo;
}

/** UPC-A (12 cifre, prodotti americani) diventa EAN-13 con uno 0 davanti, come su Open Food Facts. */
export const normalizzaCodice = (c: string) => (c.length === 12 ? `0${c}` : c);

export async function creaLettore(): Promise<Lettore> {
  const Nativo = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): DetectorLike; getSupportedFormats(): Promise<string[]> } })
    .BarcodeDetector;
  let detector: DetectorLike | null = null;
  let tipo: Lettore['tipo'] = 'browser';
  if (Nativo) {
    try {
      const supportati = await Nativo.getSupportedFormats();
      if (supportati.includes('ean_13')) detector = new Nativo({ formats: FORMATI.filter((f) => supportati.includes(f)) });
    } catch {
      detector = null;
    }
  }
  if (!detector) {
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
      import('barcode-detector/ponyfill'),
      import('zxing-wasm/reader/zxing_reader.wasm?url'),
    ]);
    prepareZXingModule({
      overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
    });
    detector = new BarcodeDetector({ formats: [...FORMATI] });
    tipo = 'libreria';
  }
  const d = detector;
  return {
    tipo,
    async leggi(video) {
      if (video.readyState < 2) return null;
      const trovati = await d.detect(video);
      for (const t of trovati) {
        const c = t.rawValue.trim();
        if (cifraControlloValida(c)) return normalizzaCodice(c);
      }
      return null;
    },
  };
}
