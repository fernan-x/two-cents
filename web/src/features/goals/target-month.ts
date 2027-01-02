/** A goal's date is chosen by month and kept as that month's last day. */
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);

export function shiftMonth(date: string, by: number): string {
  const [year, month] = date.split('-').map(Number);
  return lastDay(year, month - 1 + by);
}

export const goalMonth = (date: string, language: string): string =>
  new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : 'fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  );
