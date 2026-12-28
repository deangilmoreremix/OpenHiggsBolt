import { assistantErrorMessage } from '@/utils/assistant/assistantRequestCoordinator';

const storageMessages: Readonly<Record<string, string>> = {
  DOCUMENT_HISTORY_LIMIT: 'Scene history quota reached. Ask an admin to raise it, then retry; versions aren\'t deleted.',
  DOCUMENT_QUOTA_EXCEEDED: 'Scene document storage quota reached. Ask an admin to raise it, then retry; versions aren\'t deleted.',
  WORKSPACE_STORAGE_QUOTA_EXCEEDED: 'Workspace file storage quota reached. Ask an admin to raise it, then retry; files aren\'t deleted.',
  WORKSPACE_STORAGE_COUNT_EXCEEDED: 'Workspace history file quota reached. Ask an admin to raise it, then retry; files aren\'t deleted.',
};

/** Presentation only; keep the original failure, quota enforcement and retry decision unchanged. */
export function previzErrorMessage(error: unknown): string {
  const message = assistantErrorMessage(error);
  return Object.prototype.hasOwnProperty.call(storageMessages, message) ? storageMessages[message] : message;
}
