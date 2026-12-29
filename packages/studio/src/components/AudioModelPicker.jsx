"use client";

import { useState } from "react";

// Same layout as the Video Studio model picker: provider logos down the left,
// type tabs, search, then the models.

export const AUDIO_TYPES = ["speech", "music", "sfx", "clone", "edit"];

const TYPE_BY_ID = {
  "suno-create-music": "music",
  "minimax-music-3.0": "music",
  "lyria-3-pro": "music",
  "lyria-3": "music",
  "lyria-2": "music",
  "suno-generate-sounds": "sfx",
  "mmaudio-v2-text-to-audio": "sfx",
  "suno-voice-clone": "clone",
  "minimax-voice-clone": "clone",
  "suno-remix-music": "edit",
  "suno-extend-music": "edit",
  "suno-add-vocals": "edit",
  "suno-add-instrumental": "edit",
  "suno-generate-mashup": "edit",
  "suno-convert-to-wav": "edit",
};

// Anything not listed above turns text into speech.
export const audioModelType = (id) => TYPE_BY_ID[id] || "speech";

const PROVIDERS = [
  { id: "minimax", name: "MiniMax", match: /^minimax/, initials: "MX", logo: "https://cdn.muapi.ai/models/minimax.png" },
  { id: "suno", name: "Suno", match: /^suno/, initials: "Su", logo: "https://cdn.muapi.ai/models/suno.png" },
  { id: "google", name: "Google", match: /^(gemini|lyria)/, initials: "G", logo: "https://cdn.muapi.ai/models/gemini.png" },
  { id: "elevenlabs", name: "ElevenLabs", match: /^elevenlabs/, initials: "11" },
  { id: "fish", name: "Fish Audio", match: /^fish/, initials: "FA" },
  { id: "mmaudio", name: "MMAudio", match: /^mmaudio/, initials: "MM" },
];

const providerOf = (id) => PROVIDERS.find((p) => p.match.test(id)) || { id: "muapi", name: "MuAPI", initials: "AI" };

const ProviderMark = ({ provider }) =>
  provider.logo ? (
    <img src={provider.logo} alt="" className="w-full h-full object-contain p-1" />
  ) : (
    <span className="text-[10px] font-black">{provider.initials}</span>
  );

// Defined outside the component so React runs it once, not on every render.
const scrollToRow = (el) => el?.scrollIntoView?.({ block: "nearest" });

export default function AudioModelPicker({ models, selectedId, onSelect, copy }) {
  const [type, setType] = useState("all");
  const [providerId, setProviderId] = useState("all");
  const [search, setSearch] = useState("");

  const inType = models.filter((m) => type === "all" || audioModelType(m.id) === type);
  const providers = [...new Set(inType.map((m) => providerOf(m.id)))];
  const query = search.trim().toLowerCase();
  const shown = inType.filter((m) => {
    const provider = providerOf(m.id);
    if (providerId !== "all" && provider.id !== providerId) return false;
    return `${m.name} ${provider.name} ${m.description || ""}`.toLowerCase().includes(query);
  });

  const circle = (active) =>
    `w-8 h-8 shrink-0 rounded-full flex items-center justify-center overflow-hidden border transition-all ${
      active ? "bg-primary/15 text-primary border-primary/40" : "bg-white/[0.02] text-white/50 border-white/[0.04] hover:bg-white/5 hover:text-white"
    }`;

  return (
    <div className="flex gap-3 h-[50vh] min-h-[240px] max-h-[460px]">
      <div className="flex flex-col gap-2 items-center pr-2 border-r border-white/5 overflow-y-auto custom-scrollbar w-10 shrink-0">
        <button type="button" title={copy.picker.allProviders} aria-label={copy.picker.allProviders} aria-pressed={providerId === "all"} onClick={() => setProviderId("all")} className={circle(providerId === "all")}>
          ★
        </button>
        {providers.map((p) => (
          <button key={p.id} type="button" title={p.name} aria-label={p.name} aria-pressed={providerId === p.id} onClick={() => setProviderId(p.id)} className={circle(providerId === p.id)}>
            <ProviderMark provider={p} />
          </button>
        ))}
      </div>

      <div className="flex-1 flex flex-col gap-2 min-w-0">
        <div className="flex flex-wrap gap-1">
          {["all", ...AUDIO_TYPES].map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={type === id}
              onClick={() => {
                setType(id);
                setProviderId("all");
              }}
              className={`rounded-lg px-1.5 py-1.5 text-[10px] font-bold border ${
                type === id ? "bg-primary/15 text-primary border-primary/30" : "bg-white/[0.02] text-white/50 border-white/[0.04] hover:text-white"
              }`}
            >
              {copy.picker.types[id]}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (e.target.value.trim()) setProviderId("all");
          }}
          placeholder={copy.picker.searchPlaceholder}
          aria-label={copy.picker.searchPlaceholder}
          className="w-full bg-white/5 rounded-xl px-3 py-2 text-xs text-white border border-white/5 outline-none focus:border-primary/50"
        />
        <div role="group" aria-label={copy.sidebar.modelLabel} className="flex flex-col gap-1.5 overflow-y-auto custom-scrollbar flex-1 pr-1">
          {shown.length === 0 && <div className="text-xs text-white/40 text-center py-6">{copy.picker.noModels}</div>}
          {shown.map((model) => {
            const selected = model.id === selectedId;
            return (
              <button
                key={model.id}
                type="button"
                aria-pressed={selected}
                data-model-id={model.id}
                ref={selected ? scrollToRow : undefined}
                onClick={() => onSelect(model.id)}
                className={`w-full text-left flex items-center gap-3 p-2.5 rounded-2xl border ${
                  selected ? "bg-white/5 border-white/10" : "border-transparent hover:bg-white/5"
                }`}
              >
                <span className="w-8 h-8 shrink-0 rounded-xl border border-white/5 bg-white/[0.02] flex items-center justify-center overflow-hidden text-primary">
                  <ProviderMark provider={providerOf(model.id)} />
                </span>
                <span className="flex flex-col min-w-0 flex-1">
                  <span className="text-xs font-bold text-white truncate">{model.name}</span>
                  <span className="text-[10px] text-white/45 truncate">{providerOf(model.id).name}</span>
                </span>
                {selected && <span className="text-primary text-sm">✓</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
