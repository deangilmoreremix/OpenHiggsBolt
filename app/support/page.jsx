import { GUIDE_CSS } from '../../src/studioGuides/renderGuide.js';
import { LEGAL_CSS, legalMetadata, renderLegalHtml } from '../../src/legal/renderLegal.js';

// Public page: no sign-in (middleware.js protects only the listed routes). Static copy from src/legal/legalPages.js.
export const metadata = legalMetadata('support');

export default function LegalPage() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS + LEGAL_CSS }} />
      <div dangerouslySetInnerHTML={{ __html: renderLegalHtml('support') }} />
    </>
  );
}
