'use client';

import React from 'react';
import {
  PromptPopover, PromptPopoverHeader, PromptMenuList, PromptMenuItem, PromptChevronIcon, promptControlClassName, PROMPT_CONTROL_LABEL_CLASS,
} from 'studio/src/components/prompt/PromptComposer';
import { tip } from './options.js';

export default function Menu({ id, label, header, items, selected, onPick, icon, open, setOpen }) {
  return (
    <div className="relative">
      <button type="button" id={`md-${id}-btn`} {...tip(id)} onClick={(e) => { e.stopPropagation(); setOpen(open === id ? null : id); }} className={promptControlClassName({ active: open === id })}>
        {icon}<span className={PROMPT_CONTROL_LABEL_CLASS}>{label}</span><PromptChevronIcon />
      </button>
      {open === id && (
        <PromptPopover onClick={(e) => e.stopPropagation()}>
          <PromptPopoverHeader>{header}</PromptPopoverHeader>
          <PromptMenuList>
            {items.map((item) => (
              <PromptMenuItem key={item.id} selected={item.id === selected} description={item.description}
                onClick={(e) => { e.stopPropagation(); onPick(item.id); setOpen(null); }}>{item.label}</PromptMenuItem>
            ))}
          </PromptMenuList>
        </PromptPopover>
      )}
    </div>
  );
}
