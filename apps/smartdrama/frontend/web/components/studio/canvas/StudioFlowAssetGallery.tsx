'use client'

/* eslint-disable @next/next/no-img-element -- 只读展示服务端素材 URL。 */
import type { StudioFlowAssetFormPreview } from '@/types/studio'
import { openImagePreviewModal } from '@/utils/openImagePreviewModal'
import { StudioCanvasTooltip } from './StudioCanvasTooltip'

export function StudioFlowAssetGallery({
  assetTitle,
  forms
}: {
  assetTitle: string
  forms: StudioFlowAssetFormPreview[]
}) {
  return (
    <section className="studio-flow-asset-gallery nodrag nowheel" aria-label={`${assetTitle} forms`}>
      <div className="studio-flow-asset-gallery__track">
        {forms.map((form) => (
          <article key={form.formId} className="studio-flow-asset-gallery__form">
            <header>
              <strong>{form.name}</strong>
              <span>{form.images.length}  images</span>
            </header>
            {form.prompt ? <StudioCanvasTooltip title={form.prompt}><p>{form.prompt}</p></StudioCanvasTooltip> : null}
            {form.images.length ? (
              <div className="studio-flow-asset-gallery__images">
                {form.images.map((image, imageIndex) => (
                  <button
                    key={String(image.imageId)}
                    type="button"
                    className={image.selected ? 'is-selected' : ''}
                    aria-label={`Preview ${form.name} ${image.name || `image ${imageIndex + 1}`}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      openImagePreviewModal({
                        url: image.imageUrl,
                        title: `${assetTitle} · ${form.name}${image.name ? ` · ${image.name}` : ''}`
                      })
                    }}
                  >
                    <img src={image.imageUrl} alt={`${form.name} ${image.name || `Image ${imageIndex + 1}`}`} draggable={false} />
                    {image.selected ? <span>Main</span> : null}
                  </button>
                ))}
              </div>
            ) : <small>No image generated</small>}
          </article>
        ))}
      </div>
    </section>
  )
}
