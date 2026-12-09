import { cn } from "@/lib/utils";

interface ContentLayoutProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  /** One short line under the title: a count or a fact, not a tagline. */
  description?: React.ReactNode;
  /** The page's toolbar, on the title's row (search, sort, the main action). */
  actions?: React.ReactNode;
}

/** A page: title and toolbar in one row, then the content, all in one scroll area. */
export const ContentLayout = ({ children, className, title, description, actions }: ContentLayoutProps) => (
  <div className={cn("h-full overflow-auto px-7 pb-8 pt-5", className)}>
    {(title || actions) && (
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          {title && <h1 className="font-serif text-[22px] font-semibold leading-tight text-foreground">{title}</h1>}
          {description && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
    )}
    {children}
  </div>
);
