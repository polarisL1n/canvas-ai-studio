'use client';
import * as S from '@radix-ui/react-select';
import {Check,ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';
export const Select=S.Root,SelectValue=S.Value;
export function SelectTrigger({className,children,...p}){return <S.Trigger data-slot="select-trigger" className={cn('flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',className)} {...p}>{children}<S.Icon asChild><ChevronDown className="size-4 shrink-0 opacity-60"/></S.Icon></S.Trigger>}
export function SelectContent({children,...p}){return <S.Portal><S.Content position="popper" sideOffset={4} data-slot="select-content" className="z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-lg" {...p}><S.Viewport className="p-1">{children}</S.Viewport></S.Content></S.Portal>}
export function SelectItem({children,...p}){return <S.Item data-slot="select-item" className="relative flex min-h-8 select-none items-center rounded-sm pl-2 pr-8 text-xs outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground" {...p}><S.ItemText>{children}</S.ItemText><S.ItemIndicator className="absolute right-2"><Check className="size-4"/></S.ItemIndicator></S.Item>}
