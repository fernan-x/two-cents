import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

import ShareScreen from '@/app/(app)/budgets/[budgetId]/share';

import { resetRouter } from '../../../test/router-mock';
import { BUDGET_ID, freeze, loaded, november, renderWith, START } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { createMonth: jest.fn(), months: jest.fn(async () => ({ months: [], nextCursor: null })) } }));
jest.mock('@/features/budgets/api', () => ({ budgetsApi: { open: jest.fn(async () => undefined) } }));
jest.mock('./api', () => ({
  dashboardApi: { month: jest.fn(), trends: jest.fn(async () => { throw new Error('none'); }), markTransfer: jest.fn(), unmarkTransfer: jest.fn(), recap: jest.fn(), setRecap: jest.fn() },
}));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
const mockDeleted: string[] = [];
jest.mock('expo-file-system', () => ({
  File: class {
    exists = true;
    mockUri: string;
    constructor(mockUri: string) {
      this.mockUri = mockUri;
    }
    delete() {
      mockDeleted.push(this.mockUri);
    }
  },
}));

const share = Sharing.shareAsync as jest.Mock;
const open = (input = november()) => renderWith(<ShareScreen />, loaded(input));

describe('Share a month (US8)', () => {
  beforeEach(() => {
    freeze('2026-11-12T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID, month: START });
    mockDeleted.length = 0;
    (Sharing.isAvailableAsync as jest.Mock).mockReset().mockResolvedValue(true);
    share.mockReset().mockResolvedValue(undefined);
    (captureRef as jest.Mock).mockReset().mockImplementation(async (_ref, o) => (o.result === 'base64' ? 'AAAA' : 'file:///cache/shot.png'));
    (Print.printToFileAsync as jest.Mock).mockReset().mockResolvedValue({ uri: 'file:///cache/print.pdf', numberOfPages: 1 });
  });
  afterEach(() => jest.useRealTimers());

  it('previews everything first and shares nothing by itself', async () => {
    await open();
    for (const text of ['Novembre 2026', 'Provisoire, au 12 nov. 2026', 'Courses', 'Épargne'])
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1 050,00 €/).length).toBeGreaterThan(0);
    expect(captureRef).not.toHaveBeenCalled();
    expect(share).not.toHaveBeenCalled();
  });

  it('shows the sharer’s own private lines only as one amount', async () => {
    const input = november();
    const mine = input.lines.map((l) => (l.id === 'Courses' ? { ...l, isPrivate: true, isEnvelope: true, group: 'personal' as const, ownerMembershipId: 'maelle' } : l));
    await open({ ...input, lines: mine });
    expect(screen.queryByText(/Courses|Surprise/)).toBeNull();
    expect(screen.getByText('Dont privé')).toBeTruthy();
    expect(screen.getByText('432,00 € sur 450,00 €')).toBeTruthy();
  });

  it('shares an image, then deletes the file', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Partager en image' }));
    await waitFor(() => expect(mockDeleted).toEqual(['file:///cache/shot.png']));
    expect(share).toHaveBeenCalledWith('file:///cache/shot.png', expect.objectContaining({ mimeType: 'image/png' }));
  });

  it('shares a PDF made of the same picture, then deletes the file', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Partager en PDF' }));
    await waitFor(() => expect(mockDeleted).toEqual(['file:///cache/print.pdf']));
    const page = (Print.printToFileAsync as jest.Mock).mock.calls[0][0] as { html: string; height: number };
    expect(page.html).toContain('data:image/png;base64,AAAA');
    // Shorter than the page: otherwise iOS adds a blank second one.
    expect(Number(/height:(\d+)px/.exec(page.html)?.[1])).toBeLessThan(page.height);
    expect(share).toHaveBeenCalledWith('file:///cache/print.pdf', expect.objectContaining({ mimeType: 'application/pdf' }));
  });

  it('deletes the file when sharing fails or is cancelled, and says it failed', async () => {
    share.mockRejectedValue(new Error('cancelled'));
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Partager en image' }));
    await waitFor(() => expect(screen.getByText(/n’a pas pu être créé/)).toBeTruthy());
    expect(mockDeleted).toEqual(['file:///cache/shot.png']);
  });

  it('explains when the device cannot share', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Partager en image' }));
    await waitFor(() => expect(screen.getByText(/n’est pas disponible sur cet appareil/)).toBeTruthy());
    expect(captureRef).not.toHaveBeenCalled();
  });

  it('a closed month is not provisional', async () => {
    await open(november({ status: 'closed' }));
    expect(screen.queryByText(/Provisoire/)).toBeNull();
    expect(screen.getByText('Chiffres définitifs')).toBeTruthy();
  });
});
