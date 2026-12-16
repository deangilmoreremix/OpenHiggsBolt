import React, { useEffect, useState } from 'react';
import { semantic } from '@/shared/styles/designTokens';
import { storeFile } from '../lib/mediaUpload';

/**
 * Publish the finished film to social platforms through Upload-Post, with the account's OWN Upload-Post key
 * (upstream video-shotcraft publish/upload_post.py; the app is bring-your-own-key). Posting is public and hard to undo,
 * so nothing is sent until the person has seen the caption and platforms and pressed "Yes, publish" on a second step.
 */

export const PLATFORM_LABELS: Record<string, string> = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', facebook: 'Facebook', x: 'X', threads: 'Threads', bluesky: 'Bluesky', pinterest: 'Pinterest',
};

interface Account { configured: boolean; masked?: string; user?: string; connected?: string[] | null }
interface Result { platform: string; status: string; url: string | null; error: string | null; note: string | null }

const box: React.CSSProperties = { background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: 12, padding: 12 };
const field: React.CSSProperties = { background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '6px 8px', fontSize: 12, color: 'inherit', width: '100%' };
const btn = (primary: boolean): React.CSSProperties => ({ padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: primary ? 600 : 400, background: primary ? '#22c55e' : 'transparent', color: primary ? '#04130a' : 'inherit', border: primary ? 'none' : '1px solid var(--border-color)' });

/** The caption the dialog starts from: the film's title, then its summary (editable). */
export const draftCaption = (title: string, summary?: string): { title: string; description: string } => ({
  title: title.replace(/\s+/g, ' ').trim().slice(0, 100),
  description: (summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000),
});

export const PublishDialog: React.FC<{ filmTitle: string; summary?: string; videoBlobUrl?: string; onClose: () => void }> = ({ filmTitle, summary, videoBlobUrl, onClose }) => {
  const [account, setAccount] = useState<Account | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [profileInput, setProfileInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const start = draftCaption(filmTitle, summary);
  const [title, setTitle] = useState(start.title);
  const [description, setDescription] = useState(start.description);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [schedule, setSchedule] = useState('');
  const [youtubePrivacy, setYoutubePrivacy] = useState<'private' | 'unlisted' | 'public'>('private');
  const [aiGenerated, setAiGenerated] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [outcome, setOutcome] = useState<{ state: string; requestId?: string; status?: string; results?: Result[] } | null>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/motion-studio/publish/account').then((r) => r.json()).then((a: Account) => live && setAccount(a)).catch(() => live && setAccount({ configured: false }));
    return () => { live = false; };
  }, []);

  // While a post is publishing, ask Upload-Post where it stands every 10 s (up to 10 minutes).
  useEffect(() => {
    if (!outcome?.requestId || outcome.status === 'completed' || outcome.status === 'failed') return;
    let tries = 0;
    const id = setInterval(async () => {
      tries++;
      try {
        const s = await (await fetch(`/api/motion-studio/publish/status?requestId=${outcome.requestId}`)).json();
        setOutcome((o) => (o ? { ...o, status: s.status, results: s.results } : o));
        if (s.status === 'completed' || s.status === 'failed' || tries >= 60) clearInterval(id);
      } catch {
        if (tries >= 60) clearInterval(id);
      }
    }, 10_000);
    return () => clearInterval(id);
  }, [outcome?.requestId, outcome?.status]);

  const saveAccount = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/motion-studio/publish/account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ apiKey: keyInput.trim(), user: profileInput.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'The key could not be saved');
      setAccount(data);
      setKeyInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const forgetAccount = async () => {
    setBusy(true);
    await fetch('/api/motion-studio/publish/account', { method: 'DELETE' }).catch(() => null);
    setAccount({ configured: false });
    setPlatforms([]);
    setBusy(false);
  };

  const publish = async () => {
    if (!videoBlobUrl) return;
    setBusy(true);
    setError('');
    try {
      const blob = await (await fetch(videoBlobUrl)).blob();
      const url = await storeFile(new File([blob], `${(filmTitle || 'film').replace(/[^\w-]+/g, '-').slice(0, 50)}.mp4`, { type: 'video/mp4' }));
      if (!url) throw new Error('The film could not be saved for posting');
      const scheduledDate = schedule ? new Date(schedule).toISOString() : undefined;
      const res = await fetch('/api/motion-studio/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ videoUrl: url, title, description, platforms, scheduledDate, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, youtubePrivacy, aiGenerated, confirmed: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Upload-Post refused the post');
      setOutcome({ state: data.state, requestId: data.requestId, status: data.state === 'accepted' ? 'pending' : 'unknown' });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const connected = account?.connected ?? [];
  return (
    <div role="dialog" aria-label="Publish to social platforms" className="flex flex-col gap-3 text-xs" style={box} data-testid="publish-dialog">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-sm">Publish to social platforms</span>
        <button type="button" onClick={onClose} style={btn(false)} data-testid="publish-close">Close</button>
      </div>
      {!account && <span style={{ color: semantic.textMuted }}>Checking your Upload-Post account…</span>}
      {account && !account.configured && (
        <div className="flex flex-col gap-2" data-testid="publish-setup">
          <span style={{ color: semantic.textSecondary }}>
            Posting goes through Upload-Post with your own account: sign up at upload-post.com, create a profile and connect your social accounts to it, then create an API key in its dashboard. The free plan covers every platform here except TikTok. Your key is stored encrypted and only used when you publish.
          </span>
          <input style={field} type="password" placeholder="Upload-Post API key" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} data-testid="publish-key" autoComplete="off" />
          <input style={field} placeholder="Upload-Post profile name" value={profileInput} onChange={(e) => setProfileInput(e.target.value)} data-testid="publish-profile" />
          <button type="button" disabled={busy || keyInput.trim().length < 8 || !profileInput.trim()} onClick={() => void saveAccount()} style={btn(true)} data-testid="publish-save-key">
            {busy ? 'Checking…' : 'Check and save'}
          </button>
        </div>
      )}
      {account?.configured && !outcome && (
        <div className="flex flex-col gap-2" data-testid="publish-form">
          <span style={{ color: semantic.textMuted }}>
            Upload-Post profile {account.user} · key {account.masked} · <button type="button" onClick={() => void forgetAccount()} style={{ textDecoration: 'underline' }}>remove key</button>
          </span>
          {!videoBlobUrl && <span style={{ color: '#fcd34d' }} data-testid="publish-needs-render">Render the MP4 first: the rendered file is what gets posted.</span>}
          <div className="flex flex-wrap gap-2">
            {(connected.length ? connected : []).filter((p) => p !== 'pinterest').map((p) => (
              <label key={p} className="flex items-center gap-1">
                <input type="checkbox" checked={platforms.includes(p)} onChange={(e) => setPlatforms((cur) => (e.target.checked ? [...cur, p] : cur.filter((x) => x !== p)))} data-testid={`publish-platform-${p}`} />
                {PLATFORM_LABELS[p] ?? p}
              </label>
            ))}
            {!connected.length && <span style={{ color: semantic.textMuted }}>No social accounts are connected to this profile yet: connect them in Upload-Post.</span>}
          </div>
          <input style={field} value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="Title" data-testid="publish-title" />
          <textarea style={{ ...field, minHeight: 64 }} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Caption" data-testid="publish-description" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1">Schedule <input type="datetime-local" style={{ ...field, width: 'auto' }} value={schedule} onChange={(e) => setSchedule(e.target.value)} data-testid="publish-schedule" /></label>
            {platforms.includes('youtube') && (
              <label className="flex items-center gap-1">YouTube
                <select style={{ ...field, width: 'auto' }} value={youtubePrivacy} onChange={(e) => setYoutubePrivacy(e.target.value as typeof youtubePrivacy)}>
                  <option value="private">private</option><option value="unlisted">unlisted</option><option value="public">public</option>
                </select>
              </label>
            )}
            <label className="flex items-center gap-1"><input type="checkbox" checked={aiGenerated} onChange={(e) => setAiGenerated(e.target.checked)} /> Mark as AI-generated</label>
          </div>
          {!confirming ? (
            <button type="button" disabled={busy || !videoBlobUrl || !platforms.length || !title.trim()} onClick={() => setConfirming(true)} style={btn(true)} data-testid="publish-review">
              {schedule ? 'Schedule…' : 'Publish…'}
            </button>
          ) : (
            <div className="flex flex-col gap-2" style={{ ...box, borderColor: '#f59e0b' }} data-testid="publish-confirm">
              <span>
                {schedule ? `Schedule for ${new Date(schedule).toLocaleString()}` : 'Post now'}, publicly, to {platforms.map((p) => PLATFORM_LABELS[p] ?? p).join(', ')}, with the title “{title}”. A post can’t easily be taken back.
              </span>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void publish()} style={btn(true)} data-testid="publish-confirm-yes">{busy ? 'Sending…' : 'Yes, publish'}</button>
                <button type="button" disabled={busy} onClick={() => setConfirming(false)} style={btn(false)}>Back</button>
              </div>
            </div>
          )}
        </div>
      )}
      {outcome && (
        <div className="flex flex-col gap-1" data-testid="publish-outcome">
          <span>
            {outcome.state === 'unknown'
              ? 'The upload did not finish cleanly: it may still be publishing. It will not be sent again; its status is checked below.'
              : `Sent to Upload-Post. Status: ${outcome.status ?? 'pending'}.`}
          </span>
          {(outcome.results ?? []).map((r) => (
            <span key={r.platform}>
              {PLATFORM_LABELS[r.platform] ?? r.platform}: {r.status}
              {r.url ? <> · <a href={r.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'underline' }}>open</a></> : null}
              {r.error ? ` · ${r.error}` : r.note ? ` · ${r.note}` : ''}
            </span>
          ))}
        </div>
      )}
      {error && <span style={{ color: '#fca5a5' }} data-testid="publish-error">{error}</span>}
    </div>
  );
};
