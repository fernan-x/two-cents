import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toBlob } from 'html-to-image';
import { PDFDocument } from 'pdf-lib';
import type { Mock } from 'vitest';

import { saveFile } from '@/lib/save-file';
import SharePage from '@/routes/budgets/$budgetId/share';

import { violations } from '../../../test/axe';
import { BUDGET_ID, freeze, loaded, november, renderAt, START } from './test-utils';

vi.mock('./api', () => ({ dashboardApi: { month: vi.fn(async () => ({ notModified: true })) } }));
vi.mock('html-to-image', () => ({ toBlob: vi.fn() }));
vi.mock('@/lib/save-file', () => ({ saveFile: vi.fn() }));

const capture = toBlob as Mock;
const save = saveFile as Mock;
const share = vi.fn();
/** One transparent pixel. */
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const open = (input = november()) => renderAt([{ path: '/budgets/:budgetId/share', Component: SharePage }], `/budgets/${BUDGET_ID}/share?month=${START}`, loaded(input));
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const canShare = (can: boolean) => Object.assign(navigator, { canShare: () => can, share });

describe('Share a month (spec 005 US8)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    save.mockReset();
    share.mockReset().mockResolvedValue(undefined);
    capture.mockReset().mockImplementation(async () => Object.assign(new Blob([PNG], { type: 'image/png' }), { arrayBuffer: async () => PNG.buffer }));
    canShare(true);
  });
  afterEach(() => void vi.useRealTimers());

  it('previews everything first and shares nothing by itself', async () => {
    await open();
    for (const text of ['Novembre 2026', 'Provisoire, au 12 nov. 2026', 'Courses', 'Épargne', '1 050,00 €']) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    expect(await violations()).toEqual([]);
    expect(capture).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });

  it('shows the sharer’s own private lines only as one amount', async () => {
    const input = november();
    const lines = input.lines.map((l) => (l.id === 'Courses' ? { ...l, isPrivate: true, isEnvelope: true, group: 'personal' as const, ownerMembershipId: 'maelle' } : l));
    await open({ ...input, lines });
    expect(screen.queryByText(/Courses|Surprise/)).toBeNull();
    expect(screen.getByText('Dont privé')).toBeInTheDocument();
    expect(screen.getByText('432,00 € sur 450,00 €')).toBeInTheDocument();
  });

  it('shares an image of the preview alone', async () => {
    await open();
    await press('Partager en image');
    await waitFor(() => expect(share).toHaveBeenCalled());
    const [file] = share.mock.calls[0][0].files as File[];
    expect([file.name, file.type]).toEqual(['Novembre 2026.png', 'image/png']);
    expect(capture.mock.calls[0][0]).toBe(screen.getByTestId('summary'));
    expect(save).not.toHaveBeenCalled();
  });

  it('downloads a PDF of one page where files cannot be shared', async () => {
    canShare(false);
    await open();
    await press('Partager en PDF');
    await waitFor(() => expect(save).toHaveBeenCalled());
    const [blob, name] = save.mock.calls[0] as [Blob, string];
    expect(name).toBe('Novembre 2026.pdf');
    const bytes = await new Promise<ArrayBuffer>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const pdf = await PDFDocument.load(new Uint8Array(bytes));
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual({ width: 595, height: 595 });
  });

  it('says nothing when the member closes the share menu, and downloads when the click is too old', async () => {
    share.mockRejectedValueOnce(new DOMException('', 'AbortError')).mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
    await open();
    await press('Partager en image');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Partager en image' })).toBeEnabled());
    expect(screen.queryByText(/n’a pas pu être créé/)).toBeNull();
    expect(save).not.toHaveBeenCalled();
    await press('Partager en image');
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  });

  it('says when the summary could not be made', async () => {
    capture.mockRejectedValue(new Error('no'));
    await open();
    await press('Partager en image');
    expect(await screen.findByText(/n’a pas pu être créé/)).toBeInTheDocument();
    expect(share).not.toHaveBeenCalled();
  });

  it('a closed month is not provisional', async () => {
    await open(november({ status: 'closed' }));
    expect(screen.queryByText(/Provisoire/)).toBeNull();
    expect(screen.getByText('Chiffres définitifs')).toBeInTheDocument();
  });
});
