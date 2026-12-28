'use client';

// One step-by-step project: load it, save edits, run actions and poll while the server works.
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { call } from './api.js';

const POLL_MS = 3000;

export default function useProject(id, apiKey) {
  const [project, setProject] = useState(null);
  const [error, setError] = useState('');
  const latest = useRef(null);
  const queue = useRef(Promise.resolve());
  const accept = useCallback((p) => { latest.current = p; setProject(p); }, []);
  // One request at a time, in click order: an edit saved on blur lands before the action clicked next.
  const enqueue = useCallback((job) => {
    const next = queue.current.then(job);
    queue.current = next.catch(() => {});
    return next;
  }, []);
  const send = useCallback((method, path, body) => call(`projects/${id}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'x-api-key': apiKey } : {}) },
    body: JSON.stringify(body),
  }), [id, apiKey]);

  useEffect(() => {
    call(`projects/${id}`).then(accept).catch((e) => setError(e.message));
  }, [id, accept]);

  const running = !!project?.task?.running;
  useEffect(() => {
    if (!running) return undefined;
    let stopped = false;
    let timer;
    const poll = async () => {
      try {
        const data = await call(`projects/${id}`);
        if (!stopped) accept(data);
      } catch (e) {
        // Anything but "gone" is retried on the next tick.
        if (!stopped && e.status === 404) setError(e.message);
      }
      if (!stopped) timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    return () => { stopped = true; clearTimeout(timer); };
  }, [running, id, accept]);

  const report = (e) => { toast.error(e.message); };
  // `change` gets the latest project and returns the fields to replace.
  const save = useCallback((change) => enqueue(async () => accept(await send('PATCH', '', change(latest.current)))).catch(report), [enqueue, accept, send]);
  // A failed request may still have started the step: reload, so it is not paid for twice.
  const run = useCallback((action, extra = {}) => enqueue(() => send('POST', '/actions', { action, ...extra }).then(accept, async (e) => {
    report(e);
    accept(await call(`projects/${id}`));
  })).catch(report), [enqueue, accept, send, id]);
  const estimate = useCallback((action, ids) => enqueue(async () => ({ ...(await send('POST', '/estimate', { action, ids })), project: latest.current })), [enqueue, send]);

  /** Replaces one item of `scenes`, `assets` or `shots`; `data: null` removes it. */
  const saveItem = useCallback((list, itemId, data) => save((p) => ({
    [list]: data ? p[list].map((x) => (x.id === itemId ? { ...x, ...data } : x)) : p[list].filter((x) => x.id !== itemId),
  })), [save]);

  return { project, error, running, save, saveItem, run, estimate };
}
