import { saveFile } from '@/lib/save-file';

export type ShareFormat = 'image' | 'pdf';

/** A4 width at 72 PPI. */
const PAGE_WIDTH = 595;

const dataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result as string);
    reader.onerror = () => fail(reader.error ?? new Error('Unreadable font'));
    reader.readAsDataURL(blob);
  });

/**
 * The app's fonts on screen, written inside the picture, which cannot load anything. Left to do it,
 * `html-to-image` inserts a `<base>` element, which our security policy refuses.
 */
async function fontCss(): Promise<string> {
  await document.fonts?.ready;
  const used = new Set([...(document.fonts ?? [])].filter((f) => f.status === 'loaded').map((f) => f.unicodeRange.replace(/\s/g, '').toLowerCase()));
  const rules = [...document.styleSheets].flatMap((sheet) => {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) return [];
    return [...sheet.cssRules].flatMap((rule) => (rule instanceof CSSFontFaceRule ? [{ rule, base: sheet.href ?? location.href }] : []));
  });
  const faces = await Promise.all(
    rules.map(async ({ rule, base }) => {
      const url = /url\("?([^")]+)"?\)/.exec(rule.style.getPropertyValue('src'))?.[1];
      const range = rule.style.getPropertyValue('unicode-range').replace(/\s/g, '').toLowerCase();
      if (!url || (range && !used.has(range))) return '';
      const font = await dataUrl(await (await fetch(new URL(url, base))).blob());
      return `@font-face{font-family:${rule.style.getPropertyValue('font-family')};font-weight:${rule.style.getPropertyValue('font-weight') || 'normal'};src:url(${font}) format("woff2");}`;
    }),
  );
  return faces.join('');
}

async function pngOf(card: HTMLElement): Promise<Blob> {
  const { toBlob } = await import('html-to-image');
  const options = { pixelRatio: 3, fontEmbedCSS: await fontCss() };
  // Safari draws the first picture before the font inside it is ready; the second one is right.
  await toBlob(card, options);
  const png = await toBlob(card, options);
  if (!png) throw new Error('No picture');
  return png;
}

/** The PDF is the picture itself on one page of its own proportions, so both always match (R11). */
async function pdfOf(png: Blob, title: string): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  const picture = await pdf.embedPng(await png.arrayBuffer());
  const height = (PAGE_WIDTH * picture.height) / picture.width;
  pdf.addPage([PAGE_WIDTH, height]).drawImage(picture, { x: 0, y: 0, width: PAGE_WIDTH, height });
  return new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

const named = (error: unknown, name: string) => (error as { name?: string } | null)?.name === name;

/** Captures the preview, then opens the system's share menu, or downloads where there is none. */
export async function shareSummary(card: HTMLElement, format: ShareFormat, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const png = await pngOf(card);
  const blob = format === 'image' ? png : await pdfOf(png, title);
  const file = new File([blob], `${title}.${format === 'image' ? 'png' : 'pdf'}`, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (error) {
      if (named(error, 'AbortError')) return 'cancelled';
      // The click is too old for this browser: the file is still wanted.
      if (!named(error, 'NotAllowedError')) throw error;
    }
  }
  saveFile(file, file.name);
  return 'downloaded';
}
