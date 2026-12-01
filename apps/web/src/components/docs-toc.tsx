"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface DocsSectionItem {
  id: string;
  num: string;
  label: string;
}

export function DocsToc({ sections }: { sections: readonly DocsSectionItem[] }) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id ?? "");

  useEffect(() => {
    if (sections.length === 0) return;
    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-18% 0px -68% 0px", threshold: 0 }
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [sections]);

  return (
    <>
      {/* Mobile / tablet horizontal quick-jump strip */}
      <nav
        aria-label="On this page"
        className="flex min-w-0 gap-1.5 overflow-x-auto pb-1 lg:hidden"
      >
        {sections.map((s) => {
          const isActive = activeId === s.id;
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={() => setActiveId(s.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] transition-colors",
                isActive
                  ? "bg-[#0A0A0C] font-medium text-white"
                  : "bg-white text-[#52525B] ring-1 ring-black/[0.08] hover:text-[#0A0A0C]"
              )}
            >
              <span className={cn("font-mono text-[10.5px]", isActive ? "text-white/70" : "text-[#A1A1AA]")}>
                {s.num}
              </span>
              <span>{s.label}</span>
            </a>
          );
        })}
      </nav>

      {/* Desktop sticky left TOC */}
      <aside
        aria-label="On this page"
        className="hidden lg:sticky lg:top-24 lg:block lg:self-start"
      >
        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#A1A1AA]">
          On this page
        </div>
        <ul className="mt-4 space-y-2.5">
          {sections.map((s) => {
            const isActive = activeId === s.id;
            return (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  onClick={() => setActiveId(s.id)}
                  className={cn(
                    "group flex items-baseline gap-2.5 text-[13px] transition-colors",
                    isActive
                      ? "font-medium text-[#0A0A0C]"
                      : "text-[#71717A] hover:text-[#0A0A0C]"
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-[11px] tabular-nums transition-colors",
                      isActive ? "text-[#0A0A0C]" : "text-[#A1A1AA] group-hover:text-[#71717A]"
                    )}
                  >
                    {s.num}
                  </span>
                  <span>{s.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </aside>
    </>
  );
}
