import type { ReactNode } from 'react';

import { BackLink } from '@/components/back-link';
import { PageTitle } from '@/components/page-title';
import { Text } from '@/components/text';
import { onSubmit as afterSubmit } from '@/lib/on-submit';

/**
 * A page of at most 640 px. With `onSubmit` it is a real form: Enter sends it, and password
 * managers recognise it.
 */
export function FormScreen({ title, subtitle, back, onSubmit, children }: { title?: string; subtitle?: string; /** Address of the parent page. */ back?: string; onSubmit?: () => void; children?: ReactNode }) {
  const className = 'mx-auto flex w-full max-w-160 flex-col gap-4 p-6';
  const content = (
    <>
      {back ? <BackLink to={back} /> : null}
      {title ? <PageTitle>{title}</PageTitle> : null}
      {subtitle ? (
        <Text as="p" color="muted">
          {subtitle}
        </Text>
      ) : null}
      {children}
    </>
  );
  if (!onSubmit) return <div className={className}>{content}</div>;
  return (
    <form noValidate onSubmit={afterSubmit(onSubmit)} className={className}>
      {content}
    </form>
  );
}
