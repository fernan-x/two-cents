import { addressToOpen, openNotification, showPush } from './worker';

const scope = (windows: object[] = []) => {
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => null);
  return { worker: { registration: { showNotification }, clients: { matchAll: async () => windows, openWindow } } as never, showNotification, openWindow };
};
const clicked = (url: unknown) => ({ close: vi.fn(), data: { url } });

describe('service worker notifications', () => {
  it('shows the title and text received', async () => {
    const { worker, showNotification } = scope();
    await showPush(worker, { json: () => ({ title: 'Novembre 2026 est clôturé', body: 'Voir le récap', url: '/budgets/b' }) });
    expect(showNotification).toHaveBeenCalledWith('Novembre 2026 est clôturé', expect.objectContaining({ body: 'Voir le récap', data: { url: '/budgets/b' } }));
  });

  it.each([['nothing', null], ['something unreadable', { json: () => JSON.parse('{') }], ['null', { json: () => null }]])('still shows the name after %s', async (_name, data) => {
    const { worker, showNotification } = scope();
    await showPush(worker, data);
    expect(showNotification).toHaveBeenCalledWith('Two Cents', expect.anything());
  });

  it('opens the address in the window that is already there', async () => {
    const window = { postMessage: vi.fn(), focus: vi.fn().mockRejectedValue(new Error('not allowed')) };
    const { worker, openWindow } = scope([window]);
    const n = clicked('/budgets/b?month=2026-11-01');
    await openNotification(worker, n);
    expect(n.close).toHaveBeenCalled();
    expect(addressToOpen(window.postMessage.mock.calls[0][0])).toBe('/budgets/b?month=2026-11-01');
    expect(window.focus).toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });

  it.each([['/budgets/b', '/budgets/b'], ['https://evil.example/', '/'], ['//evil.example', '/'], ['/\\evil.example', '/'], [undefined, '/']])('with no window, %s opens %s', async (url, opened) => {
    const { worker, openWindow } = scope();
    await openNotification(worker, clicked(url));
    expect(openWindow).toHaveBeenCalledWith(opened);
  });

  it('a page only follows its own addresses', () => {
    expect(addressToOpen({ type: 'OPEN', url: '//evil.example' })).toBeNull();
    expect(addressToOpen({ type: 'OTHER', url: '/a' })).toBeNull();
    expect(addressToOpen(null)).toBeNull();
  });
});
