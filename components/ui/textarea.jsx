import {cn} from '@/lib/utils';
export function Textarea({className,...props}){return <textarea data-slot="textarea" className={cn('w-full min-h-20 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',className)} {...props}/>}
