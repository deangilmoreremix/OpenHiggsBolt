export function StudioModelMenuState({
  loading, error, hasModels, hasMatches, retry
}: {
  loading: boolean
  error: string
  hasModels: boolean
  hasMatches: boolean
  retry?: () => void
}) {
  if (loading) return <p className="studio-model-menu__state" role="status">Loading models…</p>
  if (error) return <div className="studio-model-menu__state is-error" role="alert">
    <span>{error}</span>
    {retry ? <button type="button" onClick={retry}>Reload</button> : null}
  </div>
  if (!hasModels) return <p className="studio-model-menu__state" role="status">No models of this type</p>
  if (!hasMatches) return <p className="studio-model-menu__state" role="status">No matching models</p>
  return null
}
