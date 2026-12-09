import {cn} from '@/lib/utils';
export function Card({className,...props}){return <div data-slot="card" className={cn('rounded-xl border border-border bg-card text-card-foreground shadow-sm',className)} {...props}/>}
