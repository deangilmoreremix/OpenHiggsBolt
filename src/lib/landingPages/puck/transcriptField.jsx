import React, { useRef, useState } from 'react';
import { parseVtt } from '../enhance/interactive.js';

/**
 * Editor for the transcript of a video slot (VP-062): paste WebVTT text, or upload a .vtt / .txt file. The file is read in the browser
 * (never sent anywhere) and kept as text on the component. It says how many lines it understood, so a wrong paste is obvious.
 */
export const MAX_TRANSCRIPT_CHARS = 60000;
const MAX_FILE_BYTES = 300000;
const box = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, font: 'inherit', fontFamily: 'ui-monospace, monospace', fontSize: 12 };
const btn = { padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#f8fafc', cursor: 'pointer', font: 'inherit', fontSize: 12 };

export function transcriptField(label) {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, name }) => {
      const input = useRef(null); // eslint-disable-line react-hooks/rules-of-hooks
      const [note, setNote] = useState(''); // eslint-disable-line react-hooks/rules-of-hooks
      const text = String(value || '');
      const lines = text.trim() ? parseVtt(text).length : 0;
      const take = (raw) => { onChange(String(raw || '').replace(/\r/g, '').slice(0, MAX_TRANSCRIPT_CHARS)); };
      const upload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > MAX_FILE_BYTES) { setNote('That file is too large (300 KB at most).'); return; }
        try { take(await file.text()); setNote(`Loaded ${file.name}.`); } catch { setNote('Could not read that file.'); }
      };
      return (
        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }} htmlFor={name}>{label}</label>
          <textarea id={name} style={box} rows={6} value={text} placeholder={'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nWelcome to the tour.'} onChange={(e) => take(e.target.value)} spellCheck={false} />
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
            <button type="button" style={btn} onClick={() => input.current?.click()}>Upload a .vtt file</button>
            {text ? <button type="button" style={btn} onClick={() => { take(''); setNote(''); }}>Clear</button> : null}
            <input ref={input} type="file" accept=".vtt,.txt,text/vtt,text/plain" onChange={upload} style={{ display: 'none' }} aria-label="Upload a .vtt file" data-testid="transcript-upload" />
            <span role="status" style={{ fontSize: 12, color: lines || !text.trim() ? '#475569' : '#b91c1c' }}>
              {[note, text.trim() ? (lines ? `${lines} transcript line${lines === 1 ? '' : 's'} found.` : 'No lines found. Each line needs a time such as 00:00:05.000 --> 00:00:08.000.') : ''].filter(Boolean).join(' ')}
            </span>
          </div>
        </div>
      );
    },
  };
}
