import type { FormEvent } from 'react';

/**
 * A form's `onSubmit`. The action runs just after the event, never during it: WebKit (27.2) crashes
 * the page when fields are added to a form while Enter is submitting it.
 */
export const onSubmit = (action: () => void) => (e: FormEvent) => {
  e.preventDefault();
  setTimeout(action);
};
