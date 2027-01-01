import { Icon } from '@/components/icon';

/** Error message with an icon, so meaning never relies on color alone (Principle VIII). Announced when it appears. */
export function ErrorBanner({ message }: { message: string | null | undefined }) {
  return (
    <div role="alert" className="empty:hidden">
      {message ? (
        <p className="flex items-start gap-2 rounded-md bg-danger-background p-4 font-medium text-danger-text">
          <Icon name="alert" className="mt-0.5" />
          <span className="min-w-0">{message}</span>
        </p>
      ) : null}
    </div>
  );
}
