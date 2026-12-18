export interface ProcessedLogoResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
  formatLabel: 'PNG' | 'JPEG';
}

const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB raw upload cap
const MAX_DATA_URL_LENGTH = 140_000; // ~102 KB binary, leve para Firestore e PDF

const ACCEPTED_MIME_PREFIX = 'image/';

export function isValidLogoDataUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 220_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(
    trimmed
  );
}

export function estimateDataUrlSizeKb(dataUrl?: string | null): number {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64Len = dataUrl.length - (commaIdx + 1);
  const bytes = Math.round((base64Len * 3) / 4);
  return Math.max(1, Math.round(bytes / 1024));
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'Não foi possível ler esta imagem. Use um arquivo PNG, WebP ou JPG válido.'
        )
      );
    };
    img.src = objectUrl;
  });
}

function renderScaledCanvas(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const naturalW = img.naturalWidth || img.width || 240;
  const naturalH = img.naturalHeight || img.height || 120;
  const ratio = Math.min(maxWidth / naturalW, maxHeight / naturalH, 1);
  const width = Math.max(1, Math.round(naturalW * ratio));
  const height = Math.max(1, Math.round(naturalH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  return { canvas, width, height };
}

export async function processCompanyLogoFile(
  file: File
): Promise<ProcessedLogoResult> {
  if (!file) {
    throw new Error('Selecione um arquivo de imagem.');
  }
  const hasImageMime =
    file.type.startsWith(ACCEPTED_MIME_PREFIX) ||
    /\.(png|webp|jpe?g|svg)$/i.test(file.name);
  if (!hasImageMime) {
    throw new Error('Formato não suportado. Envie uma imagem PNG, WebP ou JPG.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('A imagem escolhida excede 10 MB. Selecione um arquivo menor.');
  }

  const img = await loadImageFromFile(file);

  // Tenta manter transparência em PNG escalando progressivamente se passar do limite leve
  const stepTargets: [number, number][] = [
    [320, 160],
    [256, 128],
    [200, 100],
    [160, 80],
  ];

  for (const [maxW, maxH] of stepTargets) {
    const { canvas, width, height } = renderScaledCanvas(img, maxW, maxH);
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= MAX_DATA_URL_LENGTH) {
      return {
        dataUrl: pngUrl,
        width,
        height,
        sizeKb: estimateDataUrlSizeKb(pngUrl),
        formatLabel: 'PNG',
      };
    }
  }

  // Fallback compacto em JPEG (caso seja uma foto muito densa sem transparência)
  const { canvas, width, height } = renderScaledCanvas(img, 280, 140);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = width;
    tempCanvas.height = height;
    const tempCtx = tempCanvas.getContext('2d');
    if (tempCtx) {
      tempCtx.fillStyle = '#ffffff';
      tempCtx.fillRect(0, 0, width, height);
      tempCtx.drawImage(canvas, 0, 0);
      for (const quality of [0.85, 0.72, 0.58]) {
        const jpegUrl = tempCanvas.toDataURL('image/jpeg', quality);
        if (jpegUrl.length <= MAX_DATA_URL_LENGTH || quality === 0.58) {
          return {
            dataUrl: jpegUrl,
            width,
            height,
            sizeKb: estimateDataUrlSizeKb(jpegUrl),
            formatLabel: 'JPEG',
          };
        }
      }
    }
  }

  throw new Error(
    'Não foi possível otimizar a imagem dentro do limite leve. Tente uma logo mais simples em PNG ou WebP.'
  );
}
