'use client'

import { AssetUsagePanel } from './AssetUsagePanel'
import { CopySuggestionsPanel } from './CopySuggestionsPanel'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LayoutTemplate, Palette } from 'lucide-react'
import { useDemoPersonalize } from '../DemoPersonalizeProvider'
import { PREVIEW_LAYOUTS } from '../preview/presets'
import { layoutOnVideo } from '../preview/designAddons'
import { buildCtaSuggestions, ratingLine } from '../preview/ctaSuggestions'
import { designPrimarySlotUpdates } from '../preview/designSlots'
import { C, hintStyle, inputStyle, labelStyle, panelStyle, primaryButtonStyle, softPanelStyle } from './tokens'
import { ColorField } from './editor/ColorField'
import { LayoutThumbnails } from './LayoutThumbnails'
import { CaptionsPanel } from './CaptionsPanel'
import { PersonalizationOptions } from './PersonalizationOptions'
import { VideoRolesPanel } from '../VideoRolesPanel'
import { PersonalizationPlanPanel, type PlanSelection } from '../PersonalizationPlanPanel'
import { buildPlan, catalogChoices, type PlanItem } from '../personalizationPlan'
import { applyPlanItems, type LayerKey, type PlanApplyResult } from '../planApply'
import { deriveVideoRoles, endScreenPlan, suggestForRoles, type EndScreenPlan, type RoleSuggestion } from '../roleSuggestions'
import { buildPreviewInput } from './buildPreviewInput'
import { researchedPalette } from '../researchHelpers'
import type { ClientProfile } from '../types'
import type { PreviewLayerKind, PreviewLayoutId } from '../preview/types'

const LAYER_LABELS: Record<PreviewLayerKind, string> = {
  logo: 'Logo',
  businessName: 'Business name',
  headline: 'Headline',
  offer: 'Offer',
  cta: 'Call to action',
  productImage: 'Product image',
  serviceImage: 'Service image',
  tagline: 'Tagline',
  endCard: 'Branded end card',
  design: 'Design',
}

/**
 * The layout SmartVideo GO AI applies for the customer when they have not
 * picked one. Derived only from what actually exists:
 *   • a logo          → 'business-introduction' (leads with the brand mark)
 *   • product images  → 'product-showcase'
 *   • neither         → 'service-promotion'
 *
 * With nothing at all the provider's own neutral 'business-introduction'
 * default still applies, so a compatible layout always exists.
 */
function preferredLayout(options: { hasLogo: boolean; hasProductImages: boolean }): PreviewLayoutId {
  if (options.hasLogo) return 'business-introduction'
  if (options.hasProductImages) return 'product-showcase'
  return 'service-promotion'
}

/**
 * Simple Mode step 3 — personalize the selected video.
 *
 * Layout choice is NEVER a gate: SmartVideo GO AI applies a compatible layout
 * automatically from what already exists, and the visitor may change it in the
 * optional strip below. Every visible field is editable; nothing is invented
 * (an empty Offer stays empty rather than being filled with a made-up promo).
 */
export interface StepPersonalizeProps {
  /**
   * Set once the visitor picks a layout chip. Held by the wizard so the choice
   * survives leaving and returning to step 3 (whose component unmounts).
   */
  layoutChosenByUser?: boolean
  /** Called when the visitor picks a layout chip, so the wizard can remember it. */
  onChooseLayout?: () => void
}

export function StepPersonalize({
  layoutChosenByUser: chosenByWizard,
  onChooseLayout,
}: StepPersonalizeProps = {}): React.JSX.Element {
  const ctx = useDemoPersonalize()
  const {
    source,
    previewVideo,
    clientForm = {},
    selectedBusiness = null,
    updateClientForm,
    assets,
    previewSettings,
    setPreviewLayout,
    remotionDesignTemplates = [],
    updatePreviewLayer,
    updatePreviewBrandColors,
    updatePreviewComposition,
    setGuidedStep,
    discoveredAssets = [],
    discoveredProfile = null,
    importDiscoveredAssets,
    deleteLibraryAsset,
  } = ctx

  // LOCAL-only marker: once the visitor picks a layout chip, the auto-apply
  // below stops overriding their choice for the rest of this visit. Falls back
  // to local state when the component is used outside the wizard.
  const [localChosenByUser, setLocalChosenByUser] = useState(false)
  // The website's own colours, offered as one-click swatches. Which colour a
  // swatch sets is the visitor's pick (primary by default).
  const sitePalette = researchedPalette(ctx.businessResearch?.result?.brandColors)
  const [swatchTarget, setSwatchTarget] = useState<'primary' | 'accent' | 'text'>('primary')
  const layoutChosenByUser = chosenByWizard || localChosenByUser

  const layers = previewSettings.layers

  // "For this video": the video's own roles matched to what the business's website offers. Suggestions only.
  const roleRows = useMemo(() => {
    if (discoveredAssets.length === 0 && !discoveredProfile) return []
    const roles = deriveVideoRoles({
      layers: previewSettings.layers,
      showEndCard: previewSettings.showEndCard,
      hasSpokesperson: previewVideo?.kind === 'recast',
      hasVoiceover: (previewSettings.audioTracks ?? []).some((t) => t.kind === 'voiceover'),
    })
    return suggestForRoles(roles, {
      assets: discoveredAssets, profile: discoveredProfile, client: clientForm,
      placed: { logo: Boolean(assets?.primaryLogo), products: (assets?.products?.length || 0) > 0 },
      brandColors: previewSettings.brandColors,
    })
  }, [discoveredAssets, discoveredProfile, previewSettings.layers, previewSettings.showEndCard, previewSettings.audioTracks, previewSettings.brandColors, previewVideo?.kind, clientForm, assets?.primaryLogo, assets?.products?.length])

  const endScreen = useMemo(() => {
    if (discoveredAssets.length === 0 && !discoveredProfile) return null
    return endScreenPlan({
      assets: discoveredAssets, profile: discoveredProfile, client: clientForm,
      showEndCard: previewSettings.showEndCard, logoPlaced: Boolean(assets?.primaryLogo),
    })
  }, [discoveredAssets, discoveredProfile, clientForm, previewSettings.showEndCard, assets?.primaryLogo])

  const applyEndScreen = (plan: EndScreenPlan) => {
    if (plan.turnOn) updatePreviewComposition({ showEndCard: true })
    if (plan.logoAssetId) void importDiscoveredAssets?.({ ids: [plan.logoAssetId], section: 'logo' })
    if (Object.keys(plan.patch).length > 0) updateClientForm({ ...clientForm, ...plan.patch })
  }

  // "Prepare this video": the chosen products and services, and the plan built from them.
  const [planSelection, setPlanSelection] = useState<PlanSelection>({ products: [], services: [] })
  const catalog = useMemo(() => catalogChoices(discoveredProfile), [discoveredProfile])
  const planRoles = useMemo(() => deriveVideoRoles({
    layers: previewSettings.layers,
    showEndCard: previewSettings.showEndCard,
    hasSpokesperson: previewVideo?.kind === 'recast',
    hasVoiceover: (previewSettings.audioTracks ?? []).some((t) => t.kind === 'voiceover'),
  }), [previewSettings.layers, previewSettings.showEndCard, previewSettings.audioTracks, previewVideo?.kind])
  const discoveredColors = useMemo(() => {
    const b = discoveredProfile?.brand
    if (b?.primary_color || b?.accent_color) return { primary: b.primary_color ?? undefined, accent: b.accent_color ?? undefined }
    const pal = researchedPalette(ctx.businessResearch?.result?.brandColors)
    return pal.length ? { primary: pal[0], accent: pal[1] } : null
  }, [discoveredProfile, ctx.businessResearch?.result?.brandColors])
  const plan = useMemo(() => {
    if (discoveredAssets.length === 0 && !discoveredProfile) return []
    const count = (kind: PreviewLayerKind) => previewSettings.layers.filter((l) => l.kind === kind && l.visible !== false).length
    return buildPlan({
      assets: discoveredAssets, profile: discoveredProfile, client: clientForm, roles: planRoles,
      slots: { product: count('productImage'), service: count('serviceImage') },
      placed: { logo: Boolean(assets?.primaryLogo), products: (assets?.products?.length || 0) > 0, firstFrame: Boolean(assets?.firstFrame), lastFrame: Boolean(assets?.lastFrame) },
      showEndCard: previewSettings.showEndCard, brandColors: previewSettings.brandColors, discoveredColors, selection: planSelection,
    })
  }, [discoveredAssets, discoveredProfile, clientForm, planRoles, previewSettings.layers, previewSettings.showEndCard, previewSettings.brandColors, assets?.primaryLogo, assets?.products?.length, assets?.firstFrame, assets?.lastFrame, discoveredColors, planSelection])

  const applyPlan = (items: PlanItem[]): Promise<PlanApplyResult> => {
    const layerOf = (key: LayerKey) => layers.find((l) => l.kind === key)
    return applyPlanItems(items, {
      client: clientForm,
      updateClientForm: (patch) => updateClientForm(patch),
      getLayerText: (key) => layerOf(key)?.text,
      setLayerText: (key, text) => {
        const layer = layerOf(key)
        if (layer) updatePreviewLayer(layer.id, { text })
        for (const u of designPrimarySlotUpdates(layers, remotionDesignTemplates, key, text)) updatePreviewLayer(u.layerId, { text: u.text })
      },
      importAsset: async (assetId, section) => (await importDiscoveredAssets?.({ ids: [assetId], section })) ?? [],
      removeLibraryAsset: (id) => deleteLibraryAsset?.(id),
      brandColors: previewSettings.brandColors,
      setBrandColors: (patch) => updatePreviewBrandColors(patch),
      showEndCard: previewSettings.showEndCard,
      setShowEndCard: (on) => updatePreviewComposition({ showEndCard: on }),
    })
  }

  const useRole = (row: RoleSuggestion) => {
    const a = row.action
    if (a.type === 'asset') void importDiscoveredAssets?.({ ids: [a.assetId], section: a.section })
    else if (a.type === 'text') updateClientForm({ ...clientForm, [a.field]: a.text })
    else if (a.type === 'client') updateClientForm({ ...clientForm, ...a.patch })
  }
  const logoAvailable = Boolean(assets?.primaryLogo)
  const productAvailable = (assets?.products?.length || 0) > 0
  const taglineLayer = layers.find((item) => item.kind === 'tagline')
  const activeLayout = PREVIEW_LAYOUTS.find((layout) => layout.id === previewSettings.layout) || PREVIEW_LAYOUTS[0]
  // Read what is actually on the video, not the "main design" id. A design ADDED on top keeps the layout's own
  // layers; only Replace leaves nothing but design layers.
  const showingLayout = layoutOnVideo(previewSettings)
  const designLayer = layers.find((item) => item.kind === 'design' && item.designId)
  const designOnVideo = designLayer?.designId
    ? remotionDesignTemplates.find((design) => design.id === designLayer.designId) ?? null
    : null
  const activeTemplate = showingLayout ? activeLayout : (designOnVideo ?? activeLayout)

  // Auto-apply a compatible layout on mount, and again while nothing was chosen
  // explicitly (e.g. a product photo imported later). The ref guard keeps it to
  // one call per source, so it can never loop.
  const autoAppliedRef = useRef<string | null>(null)
  useEffect(() => {
    if (layoutChosenByUser) return
    const next = preferredLayout({ hasLogo: logoAvailable, hasProductImages: productAvailable })
    if (previewSettings.layout === next) {
      autoAppliedRef.current = previewSettings.layout
      return
    }
    if (autoAppliedRef.current === next) return
    autoAppliedRef.current = next
    setPreviewLayout(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: keyed on availability, not the settings object
  }, [logoAvailable, productAvailable, previewSettings.layout, layoutChosenByUser, setPreviewLayout])

  // Keep the tagline layer in sync with the Tagline field whenever the active
  // layout has one — e.g. the customer typed a tagline under a layout without
  // a tagline layer and then switched. A non-empty field value is pushed onto
  // the layer; an empty field never wipes text the customer did not type.
  const taglineSyncRef = useRef<string>('')
  useEffect(() => {
    const fieldText = clientForm.brandDescription || ''
    const key = `${taglineLayer?.id ?? ''}|${taglineLayer?.text ?? ''}|${fieldText}`
    if (taglineSyncRef.current === key) return
    taglineSyncRef.current = key
    if (!fieldText || !taglineLayer) return
    if ((taglineLayer.text || '') === fieldText) return
    updatePreviewLayer(taglineLayer.id, { text: fieldText })
  }, [clientForm.brandDescription, taglineLayer?.id, taglineLayer?.text, updatePreviewLayer])

  /** Update a client field AND the matching layer text so both stay in sync. */
  // Suggested call-to-action lines, built only from details the business really has.
  const ctaSuggestions = buildCtaSuggestions({
    phone: clientForm.phone || selectedBusiness?.phone,
    website: clientForm.website || selectedBusiness?.website,
    email: clientForm.email || selectedBusiness?.email,
    instagram: clientForm.instagram || selectedBusiness?.instagram,
    openingHours: selectedBusiness?.openingHours,
  })

  const foundRating = ctx.foundSignals?.rating
  const foundRatingLine = ratingLine(foundRating)

  const setField = (field: keyof ClientProfile, value: string, layerKind: PreviewLayerKind) => {
    updateClientForm({ ...clientForm, [field]: value })
    const layer = layers.find((item) => item.kind === layerKind)
    if (layer) updatePreviewLayer(layer.id, { text: value })
    // An applied design keeps its primary text on its own layer; keep it in
    // sync with the form too, or the preview and export show the old value.
    for (const update of designPrimarySlotUpdates(layers, remotionDesignTemplates, layerKind, value)) {
      updatePreviewLayer(update.layerId, { text: update.text })
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: C.text }}>Personalize automatically</h2>
        <p style={{ margin: '4px 0 0', color: C.muted, fontSize: 12, lineHeight: 1.55 }}>
          SmartVideo GO AI places your real logo, photos and details on your video — edit anything you see.
        </p>
      </div>

      <PersonalizationPlanPanel plan={plan} catalog={catalog} selection={planSelection} onSelectionChange={setPlanSelection} assets={discoveredAssets} onApply={applyPlan} colors={{ cyan: C.cyan, muted: C.muted2, border: C.border }} />
      <VideoRolesPanel rows={roleRows} assets={discoveredAssets} onUse={useRole} endScreen={endScreen} onApplyEndScreen={applyEndScreen} colors={{ cyan: C.cyan, muted: C.muted2, border: C.border }} />
      <AssetUsagePanel />

      {/* ── Editable content ────────────────────────────────────────────── */}
      <div style={panelStyle}>
        <h3 style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: C.text }}>
          Your details
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 12 }}>
          <div>
            <label style={labelStyle} htmlFor="guided-business-name">Business name</label>
            <input
              id="guided-business-name"
              value={clientForm.businessName || clientForm.name || ''}
              onChange={(event) => setField('businessName', event.target.value, 'businessName')}
              placeholder="Your business name"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle} htmlFor="guided-headline">Headline</label>
            <input
              id="guided-headline"
              value={clientForm.ctaHeadline || ''}
              onChange={(event) => setField('ctaHeadline', event.target.value, 'headline')}
              placeholder={clientForm.businessName || clientForm.name || 'A short opening line'}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle} htmlFor="guided-tagline">Tagline (optional)</label>
            <input
              id="guided-tagline"
              value={clientForm.brandDescription || ''}
              onChange={(event) => setField('brandDescription', event.target.value, 'tagline')}
              placeholder="A short line about what makes your business different"
              style={inputStyle}
            />
            <p style={hintStyle}>Optional — leave it empty if you would rather not show one.</p>
            {foundRatingLine && foundRating && (
              <button
                type="button"
                data-testid="pz-rating-chip"
                title={`Published on ${foundRating.sourceUrl}`}
                onClick={() => setField('brandDescription', foundRatingLine, 'tagline')}
                style={{ ...softPanelStyle, cursor: 'pointer', padding: '3px 9px', fontSize: 11, color: C.text, marginTop: 4 }}
              >
                Use “{foundRatingLine}” — from their website
              </button>
            )}
          </div>
          <div>
            <label style={labelStyle} htmlFor="guided-offer">Offer (optional)</label>
            <input
              id="guided-offer"
              value={clientForm.offer || ''}
              onChange={(event) => setField('offer', event.target.value, 'offer')}
              placeholder="Leave empty unless you have one"
              style={inputStyle}
            />
            <p style={hintStyle}>Only add an offer you actually provide — we never invent discounts or prices.</p>
          </div>
          <div>
            <label style={labelStyle} htmlFor="guided-cta">Call to action</label>
            <input
              id="guided-cta"
              value={clientForm.callToAction || ''}
              onChange={(event) => setField('callToAction', event.target.value, 'cta')}
              placeholder={clientForm.website ? `Visit ${clientForm.website}` : clientForm.phone ? `Call ${clientForm.phone}` : 'e.g. Book a free quote'}
              style={inputStyle}
            />
            {ctaSuggestions.length > 0 && (
              <div data-testid="pz-cta-suggestions" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {ctaSuggestions.map((suggestion) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    data-testid={`pz-cta-suggestion-${suggestion.id}`}
                    title={`Built from the ${suggestion.source.toLowerCase()} on file`}
                    onClick={() => setField('callToAction', suggestion.text, 'cta')}
                    style={{ ...softPanelStyle, cursor: 'pointer', padding: '3px 9px', fontSize: 11, color: C.text }}
                  >
                    {suggestion.text}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label style={labelStyle} htmlFor="guided-phone">Phone</label>
            <input
              id="guided-phone"
              value={clientForm.phone || ''}
              onChange={(event) => updateClientForm({ ...clientForm, phone: event.target.value })}
              placeholder="(optional)"
              style={inputStyle}
            />
            <p style={hintStyle}>Shown on the branded end card.</p>
          </div>
        </div>
        <CopySuggestionsPanel client={clientForm} onPick={(field, value, layer) => setField(field, value, layer)} />
      </div>

      {/* ── Brand colors ────────────────────────────────────────────────── */}
      <div style={panelStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <Palette size={15} color={C.cyan} />
          <h3 style={{ margin: 0, fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: C.text }}>
            Brand colors
          </h3>
        </div>
        {sitePalette.length > 0 && (
          <div data-testid="pz-site-palette" style={{ ...softPanelStyle, marginBottom: 12, padding: '8px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: C.text }}>From the website</span>
              <div role="group" aria-label="Website colors" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {sitePalette.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    data-testid={`pz-site-swatch-${hex.slice(1)}`}
                    aria-label={`Use ${hex} as the ${swatchTarget} color`}
                    title={`Use ${hex} as the ${swatchTarget} color`}
                    aria-pressed={previewSettings.brandColors[swatchTarget].toLowerCase() === hex}
                    onClick={() => updatePreviewBrandColors({ [swatchTarget]: hex })}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      background: hex,
                      cursor: 'pointer',
                      border: previewSettings.brandColors[swatchTarget].toLowerCase() === hex
                        ? `2px solid ${C.text}`
                        : `1px solid ${C.borderStrong}`,
                    }}
                  />
                ))}
              </div>
              <div role="group" aria-label="Apply a website color to" style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
                {(['primary', 'accent', 'text'] as const).map((target) => (
                  <button
                    key={target}
                    type="button"
                    data-testid={`pz-site-swatch-target-${target}`}
                    aria-pressed={swatchTarget === target}
                    onClick={() => setSwatchTarget(target)}
                    style={{
                      ...softPanelStyle,
                      cursor: 'pointer',
                      padding: '2px 8px',
                      fontSize: 10,
                      textTransform: 'capitalize',
                      color: swatchTarget === target ? C.text : C.muted2,
                      fontWeight: swatchTarget === target ? 800 : 500,
                    }}
                  >
                    {target}
                  </button>
                ))}
              </div>
            </div>
            <p style={{ ...hintStyle, marginTop: 6 }}>
              Pick where a color goes, then click a swatch. You can still fine-tune every color below.
            </p>
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4" style={{ gap: 12 }}>
          {(
            [
              ['Primary', 'primary'],
              ['Accent', 'accent'],
              ['Text', 'text'],
            ] as const
          ).map(([label, key]) => (
            <ColorField
              key={key}
              id={`guided-color-${key}`}
              label={label}
              ariaLabel={`${label} brand color`}
              value={previewSettings.brandColors[key]}
              onChange={(hex) => updatePreviewBrandColors({ [key]: hex })}
              brand={previewSettings.brandColors}
              posterUrl={ctx.source?.poster ?? null}
            />
          ))}
          <div>
            <label style={labelStyle} htmlFor="guided-dim">Shade behind text</label>
            <input
              id="guided-dim"
              type="range"
              min={0}
              max={0.6}
              step={0.02}
              value={previewSettings.brandColors.backgroundDim}
              onChange={(event) => updatePreviewBrandColors({ backgroundDim: Number(event.target.value) })}
              style={{ width: '100%', accentColor: C.cyan }}
            />
          </div>
        </div>
      </div>

      {/* ── Layout (optional, never a step gate): where your branding sits ─ */}
      <div style={softPanelStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <LayoutTemplate size={15} color={C.cyan} />
          <span style={{ margin: 0, fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: C.text }}>
            Layout (optional)
          </span>
          <span style={{ marginLeft: 'auto', color: C.muted2, fontSize: 10 }}>
            {layoutChosenByUser ? 'Your choice' : 'Chosen for you'}
          </span>
        </div>
        <p style={{ ...hintStyle, marginTop: 6 }}>
          This decides where your logo, headline and call to action appear on the video.{' '}
          {layoutChosenByUser ? 'You picked' : 'We applied'}{' '}
          <strong style={{ color: C.text }}>{activeTemplate.name}</strong>
          {layoutChosenByUser ? '' : ' for you'} — {activeTemplate.description} Nothing is required to continue. Animated
          designs can be added in the next step.
        </p>
        <LayoutThumbnails
          activeLayoutId={showingLayout ? previewSettings.layout : null}
          onChoose={(layoutId) => {
            setLocalChosenByUser(true)
            onChooseLayout?.()
            setPreviewLayout(layoutId)
          }}
        />
      </div>

      {/* ── Captions (optional): the free on-device Caption Studio, the same one as in the Step 4 editor ── */}
      <PersonalizationOptions mode="choose" />

      <div style={softPanelStyle} data-testid="step3-captions">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ margin: 0, fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: C.text }}>Captions (optional)</span>
          <span style={{ marginLeft: 'auto', color: C.green, fontSize: 10 }}>Free · no credits</span>
        </div>
        <p style={{ ...hintStyle, marginTop: 6, marginBottom: 0 }}>
          Add animated captions to your video now. They are made on this device from the video&apos;s speech, or from your own subtitles, and you can keep editing them in the next step.
        </p>
        <CaptionsPanel inputProps={buildPreviewInput({ source, previewSettings, previewVideo, clientForm, assets })} />
      </div>

      {/* ── What will be placed ─────────────────────────────────────────── */}
      <div style={panelStyle}>
        <h3 style={{ margin: '0 0 10px', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: C.text }}>
          What will be placed on your video
        </h3>
        <p style={{ ...hintStyle, marginTop: 0, marginBottom: 10 }}>
          Based on the {activeTemplate.name} {showingLayout ? 'layout' : 'design'} — the preview updates as you edit.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: 8 }}>
          {layers.map((layer) => {
            const isImageLayer = layer.kind === 'logo' || layer.kind === 'productImage' || layer.kind === 'serviceImage'
            const hasImage = isImageLayer ? Boolean(layer.imageUrl) : true
            const text = layer.text || ''
            const ready = layer.kind === 'endCard' ? previewSettings.showEndCard : hasImage && (isImageLayer || text.trim().length > 0)
            return (
              <div key={layer.id} style={{ ...softPanelStyle, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  aria-hidden
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    flexShrink: 0,
                    background: ready ? C.green : C.muted2,
                  }}
                />
                <span style={{ color: C.text, fontSize: 12, fontWeight: 700 }}>{LAYER_LABELS[layer.kind]}</span>
                <span style={{ marginLeft: 'auto', color: ready ? C.green : C.muted, fontSize: 10, fontWeight: 700 }}>
                  {ready ? 'Ready' : layer.kind === 'productImage' && !productAvailable ? 'Add a photo in Advanced Editing' : isImageLayer && !hasImage ? 'Add an image' : 'Nothing to show'}
                </span>
              </div>
            )
          })}
        </div>
        {!logoAvailable && (
          <p style={hintStyle}>No logo yet — add one in Advanced Editing, or the layout works without it.</p>
        )}
        {!productAvailable && (
          <p style={hintStyle}>No product or service photos yet — add them in Advanced Editing to use those layouts fully.</p>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, color: C.text, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={previewSettings.showEndCard}
              onChange={(event) => updatePreviewComposition({ showEndCard: event.target.checked })}
            />
            Show a branded ending card
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" onClick={() => setGuidedStep(4)} style={primaryButtonStyle}>
          Preview my video
        </button>
      </div>
    </div>
  )
}
