import { DropdownMenu as Menu } from 'radix-ui';
import type { ComponentProps } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { cn } from '@/lib/cn';

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;

export function DropdownMenuContent({ className, ...props }: ComponentProps<typeof Menu.Content>) {
  return (
    <Menu.Portal>
      <Menu.Content
        sideOffset={6}
        collisionPadding={8}
        className={cn('z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-56 overflow-y-auto rounded-md border bg-background-element p-1 text-text shadow-float', className)}
        {...props}
      />
    </Menu.Portal>
  );
}

const itemClass =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-3 text-[0.9375rem]/5 font-medium outline-none data-[disabled]:cursor-default data-[disabled]:opacity-60 data-[highlighted]:bg-background-selected';

export function DropdownMenuItem({ icon, destructive, className, children, ...props }: ComponentProps<typeof Menu.Item> & { icon?: IconName; destructive?: boolean }) {
  return (
    <Menu.Item className={cn(itemClass, destructive && 'text-danger-text', className)} {...props}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </Menu.Item>
  );
}

export const DropdownMenuRadioGroup = Menu.RadioGroup;

export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof Menu.RadioItem>) {
  return (
    <Menu.RadioItem className={cn(itemClass, className)} {...props}>
      <span className="min-w-0 flex-1">{children}</span>
      <Menu.ItemIndicator>
        <Icon name="check" className="text-primary-text" />
      </Menu.ItemIndicator>
    </Menu.RadioItem>
  );
}

export function DropdownMenuSeparator() {
  return <Menu.Separator className="my-1 h-px bg-border" />;
}
