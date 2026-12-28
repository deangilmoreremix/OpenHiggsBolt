import { GUIDE_CSS } from '../../src/studioGuides/renderGuide.js';
import { renderDemosHubHtml } from '../../src/studioGuides/renderDemo.js';
import { getAllDemos, getDemoGroups } from '../../src/studioGuides/loadDemoPages.js';
import { getAllGuides, getGuideGroups } from '../../src/studioGuides/loadGuides.js';
import { SITE_NAME } from '../../src/studioGuides/studioGuides.core.js';

export const metadata = {
  title: `Studio demos: watch every studio in action | ${SITE_NAME}`,
  description: 'Short screen recordings of every SmartVideo GO studio, each with the steps, example workflows, tips and answers to common questions.',
  alternates: { canonical: '/demos/' },
};

export default function DemosHubPage() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_CSS }} />
      <div dangerouslySetInnerHTML={{ __html: renderDemosHubHtml(getDemoGroups(), getAllDemos().length, getAllGuides().length, getGuideGroups()) }} />
    </>
  );
}
