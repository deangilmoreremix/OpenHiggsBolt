// src/lib/notifications/muapiHooks.js
/**
 * MuAPI generation event hooks.
 *
 * Patches MuapiClient.prototype methods so every generation job that starts,
 * completes or fails is recorded in the unified notification center via
 * emit_notification. All MuapiClient instances automatically get the hooks.
 *
 * Rules (from PR #448):
 *   - An event is always recorded in the notification center.
 *   - A toast / sound / desktop alert is shown only when the person is not
 *     looking at the page (tab hidden, or on another page) -- "awayOnly".
 *   - Cancellations say nothing.
 *   - Errors before a job starts (key, validation, rate limit) say nothing.
 *   - Recovered jobs use the same key (job:<requestId>), so they are recorded
 *     once. A recovered job that failed is now reported.
 *   - Dedupe key `job:<requestId>` prevents duplicate recording.
 *
 * Install by calling `installMuapiHooks()` once, e.g. from StandaloneShell.js.
 */

import { supabase } from '@/lib/supabase';
import { defaultBus } from './eventBus';
import { MuapiClient } from '../muapi';

let installed = false;
let awayOnly = true; // only surface toasts when the page is not visible

/** Returns true when the document is hidden (user is away from the page). */
function isAway() {
  return typeof document !== 'undefined' && document.hidden;
}

/** Emit an in-app notification via Supabase RPC. */
async function emitNotification({
  type,
  category = 'video_production',
  title,
  summary,
  priority = 'normal',
  actionUrl = '/studio/video',
  resourceType = 'generation',
  resourceId = null,
  dedupe = null,
  onlyWhenAway = true,
}) {
  if (!dedupe) dedupe = `job:${Date.now()}:${Math.random().toString(36).slice(2)}`;

  // Dedupe via in-memory bus (same dedupeKey window).
  const emitted = defaultBus.emit(type, { dedupeKey: dedupe });
  if (!emitted) return; // duplicate within window

  try {
    await supabase.rpc('emit_notification', {
      p_type: type,
      p_category: category,
      p_title: title,
      p_summary: summary,
      p_priority: priority,
      p_action_url: actionUrl,
      p_resource_type: resourceType,
      p_resource_id: resourceId,
      p_dedupe: dedupe,
    });
  } catch {
    // Notification persistence is optional; local bus event still fired.
  }

  // Surface a toast only when away from the page.
  if (!onlyWhenAway || isAway()) {
    defaultBus.emit('generation:toast', {
      type,
      category,
      title,
      summary,
      priority,
      actionUrl,
      dedupe,
    });
  }
}

/** Infer the studio tab id from a model name. */
function inferTabId(model) {
  const m = String(model || '').toLowerCase();
  if (m.includes('image') || m.includes('flux') || m.includes('midjourney') || m.includes('seedream') || m.includes('ideogram') || m.includes('dall-e') || m.includes('stable-diffusion')) return 'image';
  if (m.includes('video') || m.includes('kling') || m.includes('seedance') || m.includes('runway') || m.includes('luma') || m.includes('minimax') || m.includes('hailuo') || m.includes('pika') || m.includes('gen-3')) return 'video';
  if (m.includes('audio') || m.includes('speech') || m.includes('elevenlabs') || m.includes('minimax-speech')) return 'audio';
  if (m.includes('lip') || m.includes('sync')) return 'lipsync';
  if (m.includes('cinema')) return 'cinema';
  if (m.includes('recast')) return 'recast';
  return 'video';
}

/** Category label for display. */
function categoryLabel(category) {
  const map = {
    image_production: 'Image',
    video_production: 'Video',
    audio: 'Audio',
    lipsync: 'Lip Sync',
    cinema: 'Cinema',
    recast: 'Recast',
  };
  return map[category] || 'Generation';
}

/**
 * Wrap a muapi prototype generation method so it emits notifications.
 * @param {object} proto - MuapiClient.prototype
 * @param {string} methodName - 'generateImage' | 'generateVideo' | ...
 * @param {string} category - notification category for this method
 */
function wrapMethod(proto, methodName, category) {
  const original = proto[methodName];
  if (!original || typeof original !== 'function') return;

  proto[methodName] = async function (params, ...rest) {
    const model = params && params.model;
    const tabId = inferTabId(model);
    const label = categoryLabel(category);

    // Create an enhanced params that captures the requestId via onRequestId,
    // chaining to the caller's own onRequestId so it still fires.
    let capturedRequestId = null;
    const enhancedParams = {
      ...params,
      onRequestId: (rid) => {
        capturedRequestId = rid;
        if (params && typeof params.onRequestId === 'function') params.onRequestId(rid);
      },
    };

    let result;
    try {
      result = await original.call(this, enhancedParams, ...rest);
    } catch (error) {
      // Only report real failures, not cancellations or pre-job errors.
      const msg = String(error && error.message || error || '');
      const isFatal = error && error.isFatal === true;
      const isRealFailure = isFatal || msg.includes('failed') || msg.includes('timed out') || msg.includes('error');
      if (!isRealFailure) throw error;

      void emitNotification({
        type: 'generation_failed',
        category,
        title: `${label} generation failed`,
        summary: msg || 'Generation failed',
        priority: 'high',
        actionUrl: `/studio/${tabId}`,
        resourceType: 'generation',
        resourceId: null,
        dedupe: `gen-fail:${tabId}:${Math.floor(Date.now() / 60000)}`,
        onlyWhenAway: awayOnly,
      });
      throw error;
    }

    // Job completed successfully. Shared dedupe key with the StandaloneShell
    // generation callback (gen-job:<requestId>) prevents duplicate rows.
    const requestId = capturedRequestId || (params && params.request_id) || null;
    if (requestId) {
      void emitNotification({
        type: 'generation_complete',
        category,
        title: `${label} generation complete`,
        summary: `Your ${tabId} result is ready`,
        priority: 'normal',
        actionUrl: `/studio/${tabId}`,
        resourceId: requestId,
        dedupe: `gen-job:${requestId}`,
        onlyWhenAway: awayOnly,
      });
    }
    return result;
  };
}

/**
 * Install generation hooks on MuapiClient.prototype.
 * Call once from StandaloneShell.js or Header.js.
 */
export function installMuapiHooks() {
  if (installed) return;
  installed = true;

  // Track page visibility for awayOnly logic.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      defaultBus.emit('visibility:change', { hidden: document.hidden });
    });
  }

  const proto = MuapiClient.prototype;
  wrapMethod(proto, 'generateImage', 'image_production');
  wrapMethod(proto, 'generateVideo', 'video_production');
  wrapMethod(proto, 'generateAudio', 'audio');
}

export { awayOnly };

/** Allow callers to override the awayOnly default. */
export function setAwayOnly(value) {
  awayOnly = Boolean(value);
}
