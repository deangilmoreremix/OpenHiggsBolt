'use client';

import React from 'react';
import { CARD, SECTION_LABEL } from './options.js';

export default function ProjectList({ projects, onOpen }) {
  return (
    <section className="pt-4">
      <h2 className={`${SECTION_LABEL} mb-4`}>Your projects</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {projects.map((p) => (
          <button key={p.id} type="button" className={`${CARD} p-3 text-left hover:border-primary/45`} onClick={() => onOpen(p.id)}>
            <span className="text-sm text-white/80 truncate">{p.title || 'Untitled drama'}</span>
            <span className="text-[10px] text-white/30">Project {p.id.slice(0, 8)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
