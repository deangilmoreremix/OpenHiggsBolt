'use client';

import { useParams } from 'next/navigation';
import { useSmartVideoAccess, ENTITLEMENTS } from '@/access/SmartVideoAccessProvider';
import { PhotoStudio } from '@/src/components/brandStudio/PhotoStudio';
import { PhotoStudioActions } from '@/src/components/brandStudio/PhotoStudioActions';

export const dynamic = "force-dynamic";

/** Photo Studio scoped to one brand: brand context in the prompt, results are that brand's shots. */
export default function BrandPhotoStudioPage() {
  const params = useParams();
  const { requireEntitlement } = useSmartVideoAccess();
  return <PhotoStudio brandId={String(params.id)} guard={(run) => requireEntitlement(ENTITLEMENTS.SMARTVIDEO_GO, run)} extras={(c) => <PhotoStudioActions {...c} />} />;
}
