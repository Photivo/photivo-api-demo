const buttonBase = 'inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold no-underline transition-colors disabled:opacity-50';

export const primaryButtonClass = `${buttonBase} bg-slate text-white hover:bg-slate-hover`;

export const secondaryButtonClass = `${buttonBase} border border-line-strong bg-card text-ink hover:bg-sheet`;

export const dangerButtonClass = `${buttonBase} border border-danger bg-card text-danger hover:bg-sheet`;

export const labelClass = 'block text-sm font-semibold text-heading';

export const fieldClass = 'mt-1.5 block h-10 w-full rounded-md border border-line-strong bg-card px-3 text-base text-ink transition-colors placeholder:text-muted focus:border-gold-ring focus:outline-none focus:ring-2 focus:ring-gold/25 disabled:bg-sheet sm:text-sm';

export const cardClass = 'rounded-card border border-line bg-card shadow-card';

export const titleClass = 'text-2xl font-bold tracking-tight text-heading';

export const leadClass = 'mt-1.5 max-w-2xl text-sm text-muted';

export const sectionTitleClass = 'text-base font-bold text-heading';

export const linkClass = 'font-semibold text-gold-ink underline-offset-4 hover:underline';
