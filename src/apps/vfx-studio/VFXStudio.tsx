import { Routes, Route } from 'react-router-dom'
import VFXGenerate from './pages/VFXGenerate'

export default function VFXStudio({ apiKey, onRequestApiKey, onDismissApiKey, templateData, renderPersonalizeAction }: { 
  apiKey?: string; 
  onRequestApiKey?: () => void;
  onDismissApiKey?: () => void;
  templateData?: { prompt?: string; aspectRatio?: string; [key: string]: any };
  renderPersonalizeAction?: (options: unknown, context?: { placement?: 'toolbar' }) => React.ReactNode;
}) {
  return (
    <Routes>
      <Route path="/" element={<VFXGenerate apiKey={apiKey} onRequestApiKey={onRequestApiKey} onDismissApiKey={onDismissApiKey} templateData={templateData} renderPersonalizeAction={renderPersonalizeAction} />} />
    </Routes>
  )
}