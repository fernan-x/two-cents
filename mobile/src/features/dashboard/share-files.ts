import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export type ShareFormat = 'image' | 'pdf';

/** A4 width at 72 PPI. */
const PAGE_WIDTH = 595;

export class SharingUnavailable extends Error {}

/** The PDF is the picture itself on one page of its own proportions, so both always match (R11). */
async function pdfOf(card: RefObject<ComponentRef<typeof View> | null>, size: { width: number; height: number }): Promise<string> {
  // Inlined: iOS cannot print local files from HTML.
  const png = await captureRef(card, { format: 'png', quality: 1, result: 'base64' });
  const height = Math.ceil((PAGE_WIDTH * size.height) / size.width);
  // A picture even slightly taller than the page adds a blank second page.
  const { uri } = await Print.printToFileAsync({
    html: `<html><head><style>@page{margin:0}body{margin:0}img{display:block;width:100%;height:${height - 2}px}</style></head><body><img src="data:image/png;base64,${png}"/></body></html>`,
    width: PAGE_WIDTH,
    height,
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  return uri;
}

/** Captures the preview, opens the share sheet, and always deletes the file afterwards. */
export async function shareSummary(
  card: RefObject<ComponentRef<typeof View> | null>,
  format: ShareFormat,
  options: { title: string; size: { width: number; height: number } },
): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new SharingUnavailable();
  const uri = format === 'image' ? await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' }) : await pdfOf(card, options.size);
  try {
    await Sharing.shareAsync(uri, {
      dialogTitle: options.title,
      ...(format === 'image' ? { mimeType: 'image/png', UTI: 'public.png' } : { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }),
    });
  } finally {
    const file = new File(uri);
    if (file.exists) file.delete();
  }
}
