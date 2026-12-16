/**
 * Two sections for facts discovered on a business's own website and approved by its owner (see enhance/profilePatch.js):
 *
 *   ProfileCards   products, services, team, events or ratings as cards (picture, title, text, one short fact, link)
 *   ImageGallery   a grid of the business's own pictures
 *
 * Both are ordinary Puck components: every visible string, picture and link is a prop with a field in config.jsx, the
 * published page renders them through the same config, text is rendered as React text (escaped), links go through
 * SafeLink (http, https, mailto, tel) and pictures through safeImageUrl. Nothing here reads HTML, CSS or scripts.
 */
import { SafeLink, useTokens, Icon } from './components.jsx';
import { ICON_PATHS } from '../siteIcons.js';
import { safeImageUrl } from '../templates.js';
import { useImageIndex } from './context.js';
import { imageAttrs } from '../enhance/performance.js';

const asList = (v) => (Array.isArray(v) ? v : []);

function Picture({ src, alt }) {
  const index = useImageIndex();
  const url = safeImageUrl(src);
  if (!url) return null;
  const attrs = index >= 0 ? imageAttrs({ index }) : { loading: 'lazy' };
  // A picture that fails to load is hidden, never shown as a broken-image box.
  return <img className="pk-pcard-img" src={url} alt={alt || ''} {...attrs} onError={(e) => { e.currentTarget.style.display = 'none'; }} />;
}

export function ProfileCards({ role = 'services', title, text, items }) {
  const t = useTokens();
  const cards = asList(items);
  if (!cards.length && !title) return null;
  return (
    <section className={`pk-pcards pk-pcards--${String(role).replace(/[^a-z]/g, '')}`}>
      {title || text ? <header className="pk-pcards-head">{title ? <h2 className="pk-h2">{t(title)}</h2> : null}{text ? <p className="pk-lede">{t(text)}</p> : null}</header> : null}
      <ul className="pk-pcards-list">
        {cards.map((c, i) => (
          <li key={i} className="pk-pcard">
            {safeImageUrl(t(c.image)) ? <Picture src={t(c.image)} alt={t(c.imageAlt)} /> : (c.icon && ICON_PATHS[c.icon] ? <span className="pk-pcard-icon" aria-hidden="true"><Icon name={c.icon} /></span> : null)}
            <div className="pk-pcard-body">
              {c.title ? <h3 className="pk-card-title">{t(c.title)}</h3> : null}
              {c.meta || c.offerMeta ? <p className="pk-pcard-meta">{t([c.meta, c.offerMeta].filter(Boolean).join(' · '))}</p> : null}
              {c.text ? <p className="pk-card-text">{t(c.text)}</p> : null}
              {c.url ? <SafeLink className="pk-btn pk-btn--secondary pk-pcard-link" href={c.url}>{t(c.linkLabel) || 'Learn more'}</SafeLink> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ImageGallery({ title, images }) {
  const t = useTokens();
  const pics = asList(images).filter((i) => safeImageUrl(t(i?.src)));
  if (!pics.length) return null;
  return (
    <section className="pk-gallery">
      {title ? <h2 className="pk-h2">{t(title)}</h2> : null}
      <ul className="pk-gallery-grid">
        {pics.map((p, i) => (
          <li key={i} className="pk-gallery-item">
            <Picture src={t(p.src)} alt={t(p.alt)} />
            {p.caption ? <small className="pk-gallery-cap">{t(p.caption)}</small> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
