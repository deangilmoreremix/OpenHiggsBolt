/**
 * Image field for the page editor: a link box plus "Choose from my library", which lists images
 * made in any studio (generation history). Only https images are offered; the page still runs the
 * value through its own safe-image check when it renders.
 */
import { useEffect, useState } from 'react';
import { usePage, useProfileImages, useProfileVideos } from './context.js';
import { parseEmbed, readEmbedMeta, EMBED_LABEL } from '../enhance/embedProviders.js';

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** The picture fields that act as a video's cover: the Thumbnail Designer is offered beside them. */
const THUMB_LABEL = /video slot|poster|thumbnail|cover picture/i;
const GIF_LABEL = /animated cover/i;
const aiBtnStyle = { marginTop: 6, marginLeft: 6, padding: '6px 10px', border: '1px solid var(--lp-accent, #d9ff00)', borderRadius: 6, background: 'transparent', color: 'var(--lp-accent, #d9ff00)', fontWeight: 700, cursor: 'pointer', font: 'inherit', fontSize: 12 };

/** The earlier thumbnails made for this page's field (kept in this browser): click one to bring it back. */
function EarlierThumbs({ page, field, current, onUse }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    let live = true;
    import('../thumbProjects.js').then((m) => { if (live) setList(m.thumbHistory(page?.id, { field, limit: 6 }).filter((e) => e.url !== current)); }).catch(() => {});
    return () => { live = false; };
  }, [page?.id, field, current]);
  if (!list.length) return null;
  return (
    <div data-earlier-thumbs style={{ marginTop: 8 }}>
      <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.8, marginBottom: 4 }}>Earlier thumbnails</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {list.map((e, i) => (
          <button key={e.url} type="button" data-earlier-thumb onClick={() => onUse(e.url)} aria-label={`Bring back earlier thumbnail ${i + 1}`} title={new Date(e.at).toLocaleString()} style={{ padding: 0, width: 64, height: 36, overflow: 'hidden', borderRadius: 6, cursor: 'pointer', background: '#000', border: '1px solid #475569' }}>
            <img src={e.url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </button>
        ))}
      </div>
    </div>
  );
}

const labelStyle = { display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 };
const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6, font: 'inherit' };
const btnStyle = { marginTop: 6, padding: '6px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#f8fafc', cursor: 'pointer', font: 'inherit', fontSize: 12 };

export const isHttpsImage = (e) => e && (e.kind || e.type) === 'image' && typeof e.url === 'string' && /^https:\/\//i.test(e.url);
export const isHttpsVideo = (e) => e && (e.kind || e.type) === 'video' && typeof e.url === 'string' && /^https:\/\//i.test(e.url);

function Library({ onPick, onClose, kind = 'image' }) {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const profilePics = useProfileImages();   // approved, rights-cleared pictures of the business profile (images only)
  const profileVideos = useProfileVideos();   // approved, rights-cleared videos of the business profile (video fields only)
  if (items === null && !err) {
    import('studio/src/lib/assetStore.js')
      .then((m) => m.listAssets({ kind, limit: 60 }))
      .then((all) => setItems((all || []).filter(kind === 'video' ? isHttpsVideo : isHttpsImage).slice(0, 60)))
      .catch(() => setErr('Could not load your library.'));
  }
  return (
    <div style={{ marginTop: 8, padding: 8, border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff' }}>
      {kind === 'image' && profilePics.length ? (
        <div data-profile-images style={{ marginBottom: 8 }}>
          <p style={{ fontSize: 12, fontWeight: 600, margin: '0 0 4px' }}>From your business profile</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
            {profilePics.map((e) => (
              <button key={e.id} type="button" data-profile-image={e.id} onClick={() => onPick(e.url)} title={e.name || ''} style={{ padding: 0, border: '1px solid #e2e8f0', borderRadius: 6, overflow: 'hidden', cursor: 'pointer', background: '#f1f5f9' }}>
                <img src={e.url} alt={e.name || 'Business picture'} loading="lazy" style={{ display: 'block', width: '100%', height: 64, objectFit: 'cover' }} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {kind === 'video' && profileVideos.length ? (
        <div data-profile-videos style={{ marginBottom: 8 }}>
          <p style={{ fontSize: 12, fontWeight: 600, margin: '0 0 4px' }}>From your business profile (approved, rights confirmed)</p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
            {profileVideos.map((v) => (
              <li key={v.id} data-profile-video={v.id} data-playable={v.playable ? 'true' : 'false'} style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid #e2e8f0', borderRadius: 6, padding: 4, background: '#f8fafc' }}>
                {v.thumbnail ? <img src={v.thumbnail} alt="" loading="lazy" style={{ width: 56, height: 40, objectFit: 'cover', borderRadius: 4, background: '#000' }} /> : <span aria-hidden style={{ width: 56, height: 40, borderRadius: 4, background: '#0f172a', color: '#fff', fontSize: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Video</span>}
                <span style={{ flex: 1, minWidth: 0, fontSize: 12, overflowWrap: 'anywhere' }}>
                  <strong>{v.name}</strong>
                  <span style={{ display: 'block', color: '#64748b' }} data-profile-video-source>
                    {v.kind === 'embed' ? `${EMBED_LABEL[v.provider] || 'Embedded'} video` : 'Video file'}
                    {v.sourcePage ? <> · from <a href={v.sourcePage} target="_blank" rel="noopener noreferrer">{hostOf(v.sourcePage) || 'its page'}</a></> : null}
                  </span>
                </span>
                {v.playable
                  ? <button type="button" data-use-profile-video={v.id} onClick={() => onPick(v.useUrl || v.url)} style={{ ...btnStyle, marginTop: 0 }}>Use</button>
                  : <a href={v.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }} title="The page's video player cannot play this address, so it is offered as a link.">Open link</a>}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {err ? <p style={{ fontSize: 12, color: '#b91c1c' }}>{err}</p> : null}
      {items && !items.length && !(kind === 'image' && profilePics.length) && !(kind === 'video' && profileVideos.length) ? <p style={{ fontSize: 12 }}>No images in your library yet. Make one in any studio and it will appear here.</p> : null}
      {items === null && !err ? <p style={{ fontSize: 12 }}>Loading…</p> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
        {(items || []).map((e) => (
          <button key={e.url} type="button" onClick={() => onPick(e.url)} title={e.name || ''} style={{ padding: 0, border: '1px solid #e2e8f0', borderRadius: 6, overflow: 'hidden', cursor: 'pointer', background: '#f1f5f9' }}>
            {kind === 'video' && !e.thumbnail_url
              ? <video src={`${e.url}#t=0.5`} muted preload="metadata" style={{ display: 'block', width: '100%', height: 64, objectFit: 'cover', background: '#000' }} />
              : <img src={e.thumbnail_url || e.url} alt={e.name || `Library ${kind}`} loading="lazy" style={{ display: 'block', width: '100%', height: 64, objectFit: 'cover' }} />}
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} style={btnStyle}>Close</button>
    </div>
  );
}

/** What the video slot holds when it is a YouTube / Vimeo / Wistia video: which one, where it came from, and a way to take it out. */
function EmbedSummary({ value, onRemove }) {
  const e = parseEmbed(value); const meta = readEmbedMeta(value);
  if (!e) return null;
  return (
    <p data-embed-summary style={{ fontSize: 12, margin: '6px 0 0', color: '#334155', overflowWrap: 'anywhere' }}>
      {EMBED_LABEL[e.provider]} video{meta.title ? `: ${meta.title}` : ''}. Plays on the page after the visitor presses play.
      {meta.sourcePage ? <> Source: <a href={meta.sourcePage} target="_blank" rel="noopener noreferrer">{hostOf(meta.sourcePage) || 'source page'}</a>.</> : null}
      {' '}<button type="button" data-remove-embed onClick={onRemove} style={{ ...btnStyle, marginTop: 0 }}>Remove video</button>
    </p>
  );
}

export function imageField(label, kind = 'image') {
  return {
    type: 'custom',
    label,
    render: ({ value, onChange, name }) => {
      const [open, setOpen] = useState(false); // eslint-disable-line react-hooks/rules-of-hooks
      const { page, tokens } = usePage(); // eslint-disable-line react-hooks/rules-of-hooks
      const [designing, setDesigning] = useState(false); // eslint-disable-line react-hooks/rules-of-hooks
      const [designErr, setDesignErr] = useState(''); // eslint-disable-line react-hooks/rules-of-hooks
      const thumb = kind !== 'video' && THUMB_LABEL.test(label);
      const wantGif = thumb && GIF_LABEL.test(label);
      return (
        <div>
          <label style={labelStyle} htmlFor={name}>{label}</label>
          <input id={name} style={inputStyle} value={value || ''} placeholder={kind === 'video' ? 'https://…/video.mp4, a YouTube / Vimeo / Wistia address, or choose from your library' : 'https://… or choose from your library'} onChange={(e) => onChange(e.target.value)} />
          <button type="button" style={btnStyle} onClick={() => setOpen((o) => !o)}>{open ? 'Hide library' : kind === 'video' ? 'Choose a video I made' : 'Choose from my library'}</button>
          {thumb ? (
            <button type="button" data-design-thumbnail data-want={wantGif ? 'gif' : 'still'} style={aiBtnStyle} disabled={designing} onClick={async () => {
              setDesignErr(''); setDesigning(true);
              try {
                const [{ openThumbnailDesigner }, { rememberThumbProject, thumbProjectFor }, { designerContextFor }] = await Promise.all([import('../designerDialog.js'), import('../thumbProjects.js'), import('../thumbContext.js')]);
                const r = await openThumbnailDesigner(designerContextFor({ page, tokens, field: name, want: wantGif ? 'gif' : 'still', initialProject: thumbProjectFor(value) }));
                if (r?.url) { rememberThumbProject(r.url, r.project, undefined, { page: page?.id, field: name }); onChange(r.url); }
              } catch (e) { setDesignErr(e?.message || 'The thumbnail designer could not open.'); }
              setDesigning(false);
            }}>{designing ? 'Designing…' : wantGif ? (value ? 'Edit / redesign animated cover' : 'Make an animated cover') : value ? 'Edit / redesign thumbnail' : 'Design a thumbnail'}</button>
          ) : null}
          {thumb && (tokens?.firstname || tokens?.company) ? <p data-design-note style={{ margin: '6px 0 0', fontSize: 11, opacity: 0.8 }}>The designer opens with {[tokens.firstname, tokens.company].filter(Boolean).join(' at ')} from "Preview as". This picture is shared by everyone who opens the page; each contact's own picture (set in Video Outreach) still wins on their personal link.</p> : null}
          {thumb ? <EarlierThumbs page={page} field={name} current={value} onUse={(u) => onChange(u)} /> : null}
          {designErr ? <p data-design-error style={{ margin: '6px 0 0', fontSize: 12, color: '#f87171' }}>{designErr}</p> : null}
          {kind === 'video' && parseEmbed(value)?.https ? <EmbedSummary value={value} onRemove={() => onChange('')} /> : null}
          {open ? <Library kind={kind} onPick={(u) => { onChange(u); setOpen(false); }} onClose={() => setOpen(false)} /> : null}
        </div>
      );
    },
  };
}

/** Swap every text field that asks for an image link for the library-aware field. */
export function withImagePickers(components) {
  const isVid = (f) => f && f.type === 'text' && /video you made/i.test(f.label || '');
  const isImg = (f) => f && f.type === 'text' && /image|photo|picture|logo|avatar/i.test(f.label || '') && !/#hex|colou?r/i.test(f.label || '');
  for (const comp of Object.values(components)) {
    const fields = comp.fields || {};
    for (const [k, f] of Object.entries(fields)) {
      if (isVid(f)) fields[k] = imageField(f.label, 'video');
      else if (isImg(f)) fields[k] = imageField(f.label);
      else if (f?.type === 'array' && f.arrayFields) {
        for (const [ak, af] of Object.entries(f.arrayFields)) if (isImg(af)) f.arrayFields[ak] = imageField(af.label);
      }
    }
  }
  return components;
}
