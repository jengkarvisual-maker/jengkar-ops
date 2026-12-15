"use client";

import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

type CollapsibleCardSectionProps = {
  children: ReactNode;
  title: string;
  description?: string;
  defaultOpen?: boolean;
  id?: string;
};

export function CollapsibleCardSection({
  children,
  title,
  description,
  defaultOpen = false,
  id,
}: CollapsibleCardSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details
      className="ui-panel group overflow-hidden"
      id={id}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      open={open}
    >
      <summary className="button-press flex min-h-[82px] cursor-pointer list-none items-center justify-between gap-4 p-4 marker:hidden md:px-5">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-foreground md:text-xl">{title}</h2>
          {description ? (
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted md:text-sm">{description}</p>
          ) : null}
        </div>
        <span className="ui-icon-tile flex h-10 w-10 shrink-0 transition-transform group-open:rotate-180">
          <ChevronDown aria-hidden="true" size={18} strokeWidth={2} />
        </span>
      </summary>
      <div className="border-t border-line/80 p-4 md:p-5">{children}</div>
    </details>
  );
}
