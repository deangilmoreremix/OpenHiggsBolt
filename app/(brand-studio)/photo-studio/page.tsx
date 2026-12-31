'use client';

import { useSmartVideoAccess, ENTITLEMENTS } from '@/access/SmartVideoAccessProvider';
import { PhotoStudio } from '@/src/components/brandStudio/PhotoStudio';
import { PhotoStudioActions } from '@/src/components/brandStudio/PhotoStudioActions';

export const dynamic = "force-dynamic";

/** Brand-less Photo Studio; an optional brand can still be picked (also via ?brand_id=). */
export default function PhotoStudioPage() {
  const { requireEntitlement } = useSmartVideoAccess();
  return <PhotoStudio guard={(run) => requireEntitlement(ENTITLEMENTS.SMARTVIDEO_GO, run)} extras={(c) => <PhotoStudioActions {...c} />} />;
}
