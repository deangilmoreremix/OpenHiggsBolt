'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  PromptPopover, PromptPopoverHeader, PromptMenuList, PromptMenuItem, PromptChevronIcon,
  promptControlClassName, PROMPT_CONTROL_LABEL_CLASS,
} from './prompt';

export type PopoverOption = { value: string; label: string; description?: string };

type Props = {
  icon?: ReactNode;
  /** text shown on the control button */
  label: string;
  /** uppercase heading inside the popover */
  title: string;
  options: PopoverOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  compact?: boolean;
  /** key into components/studio-tooltips/studioHelp.js */
  help?: string;
};

/** A prompt-bar parameter control that opens a shared PromptPopover list. */
export default function PopoverSelect({ icon, label, title, options, value, onChange, disabled, compact, help }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        disabled={disabled}
        data-help={help}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={promptControlClassName({ active: open, compact, className: 'disabled:opacity-40' })}
      >
        {icon}
        <span className={`${PROMPT_CONTROL_LABEL_CLASS} max-w-[10rem] truncate`}>{label}</span>
        <PromptChevronIcon />
      </button>
      {open && (
        <PromptPopover>
          <PromptPopoverHeader>{title}</PromptPopoverHeader>
          <PromptMenuList>
            {options.map((o) => (
              <PromptMenuItem
                key={o.value}
                selected={o.value === value}
                description={o.description}
                onClick={() => { onChange(o.value); setOpen(false); }}
              >
                {o.label}
              </PromptMenuItem>
            ))}
          </PromptMenuList>
        </PromptPopover>
      )}
    </div>
  );
}
