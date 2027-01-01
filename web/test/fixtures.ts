import type { Me } from '@two-cents/shared/contracts';

export const me: Me = {
  id: '00000000-0000-7000-8000-000000000001',
  email: 'maelle@example.com',
  emailConfirmed: true,
  firstName: 'Maëlle',
  avatarKey: 'initials',
  colorKey: 'blue',
  locale: 'fr',
  currency: 'EUR',
  signInMethods: ['password'],
  status: 'active',
  deletionScheduledAt: null,
  hasBudget: true,
};
