#!/usr/bin/env node
/**
 * beam-deploy-registered.mjs — Register Beam deployment endpoints in public.service_endpoints
 *
 * This script is called after a successful Beam deployment to register the endpoint
 * in the Supabase `public.service_endpoints` table. It uses a service role key for
 * authenticated writes and validates the endpoint URL against an approved host policy.
 *
 * Usage:
 *   node scripts/beam-deploy-registered.mjs <service-name> <deployment-id>
 *
 * Environment variables required:
 *   NEXT_PUBLIC_SUPABASE_URL — Supabase project URL
 *   SUPABASE_SERVICE_ROLE_KEY — Service role key for authenticated writes
 *   BEAM_WORKSPACE — Beam workspace ID (default: c5880882-d0df-4abf-99df-d2febbc5d8a0)
 */

import { createClient } from '@supabase/supabase-js';
import { execSync } from 'child_process';
import { URL } from 'url';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BEAM_WORKSPACE = process.env.BEAM_WORKSPACE || 'c5880882-d0df-4abf-99df-d2febbc5d8a0';
const BEAM_CONTEXT = process.env.BEAM_CONTEXT || 'default';

const APPROVED_HOSTS = [
  'app.beam.cloud',
  'beam.cloud',
];

const SERVICE_NAMES = {
  'opengrab-worker': 'opengrab-worker',
  'smartvid-downloader': 'smartvid-downloader',
  'agentsdr': 'agentsdr',
  'openchatcut': 'openchatcut',
  'smartvideo-smartsales-ai': 'smartvideo-smartsales-ai',
  'smartchat-go': 'smartchat-go',
  'smartchat-remix': 'smartchat-remix',
  'decroche': 'decroche',
  'director': 'director',
  'smartwarmupai': 'smartwarmupai',
};

function logInfo(msg) { console.log(`[INFO] ${msg}`); }
function logWarn(msg) { console.warn(`[WARN] ${msg}`); }
function logError(msg) { console.error(`[ERROR] ${msg}`); }
function logSuccess(msg) { console.log(`[OK] ${msg}`); }

async function getDeploymentUrl(serviceName, deploymentId) {
  try {
    const output = execSync(`beam deployment list --details --format json --context default`, {
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
    });
    const deployments = JSON.parse(output);
    const deployment = deployments.find(d => d.id === deploymentId || d.name === serviceName);
    if (!deployment || !deployment.stub_id) {
      throw new Error(`Deployment not found for ${serviceName} (id: ${deploymentId})`);
    }
    // URL format: https://<stub_id>-<port>.app.beam.cloud
    // We need to know the port from our service config
    const portMap = {
      'opengrab-worker': 3000,
      'smartvid-downloader': 3000,
      'agentsdr': 3000,
      'openchatcut': 5199,
      'smartvideo-smartsales-ai': 8080,
      'smartchat-go': 3000,
      'smartchat-remix': 3000,
      'decroche': 3000,
      'director': 3000,
      'smartwarmupai': 3000,
    };
    const port = portMap[serviceName] || 3000;
    const url = `https://${deployment.stub_id}-${port}.app.beam.cloud`;
    return url;
  } catch (err) {
    throw new Error(`Failed to get deployment URL: ${err.message}`);
  }
}

function validateUrl(urlString) {
  try {
    const url = new URL(urlString);
    if (url.protocol !== 'https:') {
      throw new Error('URL must use HTTPS');
    }
    const hostname = url.hostname;
    const approved = APPROVED_HOSTS.some(approved => hostname === approved || hostname.endsWith('.' + approved));
    if (!approved) {
      throw new Error(`Host ${hostname} is not in approved list: ${APPROVED_HOSTS.join(', ')}`);
    }
    return true;
  } catch (err) {
    throw new Error(`Invalid URL: ${err.message}`);
  }
}

async function registerEndpoint(serviceName, deploymentId) {
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });

  const endpointName = SERVICE_NAMES[serviceName] || serviceName;
  const url = await getDeploymentUrl(serviceName, deploymentId);

  logInfo(`Registering endpoint: ${endpointName} -> ${url}`);
  validateUrl(url);

  // Check if endpoint already exists
  const { data: existing, error: selectError } = await supabase
    .from('service_endpoints')
    .select('id, name, url, updated_at')
    .eq('name', endpointName)
    .maybeSingle();

  if (selectError) throw new Error(`Failed to query endpoint: ${selectError.message}`);

  const now = new Date().toISOString();

  if (existing) {
    // Preserve previous URL for rollback
    const previousUrl = existing.url;
    if (previousUrl !== url) {
      logInfo(`Updating existing endpoint ${endpointName}: ${previousUrl} -> ${url}`);
      const { error: updateError } = await supabase
        .from('service_endpoints')
        .update({
          url,
          previous_url: previousUrl,
          updated_at: now,
          deployed_by: 'beam-deploy-registered.mjs',
        })
        .eq('name', endpointName);
      if (updateError) throw new Error(`Failed to update endpoint: ${updateError.message}`);
      logSuccess(`Updated endpoint ${endpointName} (previous: ${previousUrl})`);
    } else {
      logInfo(`Endpoint ${endpointName} already has URL ${url}`);
    }
  } else {
    logInfo(`Creating new endpoint ${endpointName} -> ${url}`);
    const { error: insertError } = await supabase
      .from('service_endpoints')
      .insert({
        name: endpointName,
        url,
        previous_url: null,
        created_at: now,
        updated_at: now,
        deployed_by: 'beam-deploy-registered.mjs',
        workspace_id: BEAM_WORKSPACE,
        is_active: true,
      });
    if (insertError) throw new Error(`Failed to insert endpoint: ${insertError.message}`);
    logSuccess(`Created endpoint ${endpointName} -> ${url}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: node beam-deploy-registered.mjs <service-name> <deployment-id>');
    console.error('Environment variables required: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  const [serviceName, deploymentId] = args;

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    logError('Missing required environment variables: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  if (!SERVICE_NAMES[serviceName]) {
    logError(`Unknown service: ${serviceName}`);
    logInfo(`Known services: ${Object.keys(SERVICE_NAMES).join(', ')}`);
    process.exit(1);
  }

  try {
    await registerEndpoint(serviceName, deploymentId);
    logSuccess(`Endpoint registration complete for ${serviceName}`);
  } catch (err) {
    logError(err.message);
    process.exit(1);
  }
}

main();