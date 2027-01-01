import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

import '@/i18n';
import { violations } from '../../test/axe';
import { Amount } from './amount';
import { Avatar } from './avatar';
import { MonthBars } from './charts/month-bars';
import { largest, ratio } from './charts/paired-bars';
import { LabelledProgress } from './charts/progress-bar';
import { Button, ErrorBanner, FormScreen, PasswordField, TextField } from './form';
import { HeroCard, ListRow, SectionHeader } from './ui';

describe('Amount (Principle V)', () => {
  const show = (minor: string) => render(<Amount minor={minor} currency="EUR" />).container;

  it('formats a negative amount and reads the sign as a word', () => {
    const el = show('-684');
    expect(el.querySelector('[aria-hidden]')).toHaveTextContent(/^[-−]\s?6,84\s€$/);
    expect(el.querySelector('.sr-only')).toHaveTextContent(/^moins 6,84 euros$/);
  });
  it('formats a positive amount with grouping', () => {
    expect(show('186252').querySelector('[aria-hidden]')).toHaveTextContent(/1\s862,52/);
  });
  it('treats -0 as zero', () => {
    expect(show('-0').querySelector('.sr-only')).not.toHaveTextContent('moins');
  });
});

describe('charts', () => {
  it('computes ratios from exact amounts', () => {
    const max = largest(['-5', '200', '100']);
    expect([ratio('100', max), ratio('-5', max), ratio('1', 0n)]).toEqual([0.5, 0, 0]);
  });
});

describe('forms', () => {
  it('sends with Enter, links errors to their field and toggles the password', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <MemoryRouter>
        <FormScreen title="Se connecter" onSubmit={onSubmit}>
          <TextField label="E-mail" value="" onChangeText={() => undefined} error="Adresse invalide" />
          <PasswordField label="Mot de passe" value="secret" onChangeText={() => undefined} />
          <ErrorBanner message="Raté" />
          <Button type="submit" label="Envoyer" />
        </FormScreen>
      </MemoryRouter>,
    );
    expect(document.title).toBe('Se connecter · Two Cents');
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('Adresse invalide');
    expect(screen.getByLabelText('E-mail')).toBeInvalid();
    const password = screen.getByLabelText('Mot de passe');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Afficher le mot de passe' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.type(password, '{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(await violations()).toEqual([]);
  });
});

it('has no accessibility violation in the building blocks', async () => {
  render(
    <MemoryRouter>
      <h1>Accueil</h1>
      <HeroCard label="Dépensé" amount={<Amount minor="33600" currency="EUR" color="inherit" />} progress={0.8} footerStart="84 %" />
      <SectionHeader title="Objectifs" action="Tout voir" to="/goals" />
      <ListRow icon="home" title="Budget" detail="2 membres" onPress={() => undefined} />
      <Avatar firstName="Maëlle" avatarKey="initials" colorKey="blue" />
      <LabelledProgress title="Courses" permille={840} percent="84 %" detail="336 € sur 400 €" tone="warning" />
      <MonthBars rows={[{ key: 'n', label: 'nov. 2026', value: '100', text: '1 €', planned: '200', accessibilityLabel: 'novembre, 1 € sur 2 €', to: '/x' }]} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('img', { name: 'Maëlle' })).toHaveTextContent('M');
  expect(await violations()).toEqual([]);
});
