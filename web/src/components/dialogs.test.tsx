import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import '@/i18n';
import { violations } from '../../test/axe';
import { type Dialogs, DialogsProvider, useDialogs } from './dialogs';

function Opener({ ask, onAnswer }: { ask: (d: Dialogs) => Promise<unknown>; onAnswer: (v: unknown) => void }) {
  const dialogs = useDialogs();
  return <button onClick={() => void ask(dialogs).then(onAnswer)}>Ouvrir</button>;
}
const setup = async (ask: (d: Dialogs) => Promise<unknown>) => {
  const onAnswer = vi.fn();
  const user = userEvent.setup();
  render(
    <DialogsProvider>
      <Opener ask={ask} onAnswer={onAnswer} />
    </DialogsProvider>,
  );
  await user.click(screen.getByText('Ouvrir'));
  return { user, onAnswer };
};

describe('dialogs', () => {
  it('confirms', async () => {
    const { user, onAnswer } = await setup((d) => d.confirm({ title: 'Supprimer ?', body: 'Définitif.', confirm: 'Supprimer', destructive: true }));
    expect(screen.getByRole('alertdialog', { name: 'Supprimer ?' })).toHaveAccessibleDescription('Définitif.');
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
    expect(await violations()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(true));
  });

  it('answers "no" to Escape and gives the focus back', async () => {
    const { user, onAnswer } = await setup((d) => d.confirm({ title: 'Quitter ?' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(false));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByText('Ouvrir')).toHaveFocus();
  });

  it('returns the chosen value, and shows questions one after the other', async () => {
    const { user, onAnswer } = await setup((d) =>
      Promise.all([d.choose({ title: 'Portée', options: [{ value: 'one', label: 'Ce mois' }, { value: 'all', label: 'Dès ce mois' }] }), d.message({ title: 'Fait' })]),
    );
    await user.click(screen.getByRole('button', { name: 'Dès ce mois' }));
    await user.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(['all', undefined]));
  });
});
