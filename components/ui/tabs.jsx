'use client';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import {cn} from '@/lib/utils';
export const Tabs=TabsPrimitive.Root;
export function TabsList({className,...p}){return <TabsPrimitive.List data-slot="tabs-list" className={cn('inline-flex h-9 w-full items-center rounded-lg bg-muted p-1 text-muted-foreground',className)} {...p}/>}
export function TabsTrigger({className,...p}){return <TabsPrimitive.Trigger data-slot="tabs-trigger" className={cn('inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm disabled:opacity-50',className)} {...p}/>}
