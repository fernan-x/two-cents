import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import '@/i18n';
import { violations } from '../../test/axe';
import { setWidth } from '../../test/setup';
import { ResponsivePanel } from './responsive-panel';

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Ouvrir</button>
      <ResponsivePanel open={open} onClose={() => setOpen(false)} title="Nouvelle ligne">
        <input aria-label="Nom" />
      </ResponsivePanel>
    </>
  );
}

it('keeps typed text when the window crosses 1024 px, and closes with Escape', async () => {
  const user = userEvent.setup();
  render(<Page />);
  await user.click(screen.getByText('Ouvrir'));
  await user.type(screen.getByLabelText('Nom'), 'Courses');
  act(() => setWidth(1280));
  expect(screen.getByLabelText('Nom')).toHaveValue('Courses');
  act(() => setWidth(375));
  expect(screen.getByLabelText('Nom')).toHaveValue('Courses');
  expect(await violations()).toEqual([]);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Ouvrir')).toHaveFocus();
});
