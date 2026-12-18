// Renders the real AudioRecorder and MicrophoneControls (inside a VoiceProvider) for the fake-microphone Playwright checks.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { AudioRecorder } from '../../../src/components/SmartSales/AudioRecorder';
import { MicrophoneControls } from '../../../src/components/SmartSales/SpeechRecognition';
import { VoiceProvider } from '../../../src/components/SmartSales/VoiceProvider';

const transcripts: string[] = [];
(window as unknown as { __transcripts: string[] }).__transcripts = transcripts;
createRoot(document.getElementById('root')!).render(
  <VoiceProvider>
    <MicrophoneControls onTranscript={(t) => transcripts.push(t)} showWhisper={false} />
    <AudioRecorder />
  </VoiceProvider>,
);
