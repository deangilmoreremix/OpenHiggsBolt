const MAX_ENDPOINT_LENGTH = 500;
const PERCENT_ESCAPE = /^[0-9a-f]{2}$/i;

/** 校验并规范化供应商相对端点。 */
export function normalizeRelativeEndpoint(value: string, taskTemplate: boolean): string {
  const endpoint = String(value || '').trim();
  if (!endpoint) throw new Error(taskTemplate ? 'Enter the task query path' : 'Enter the model API path');
  if (endpoint.length > MAX_ENDPOINT_LENGTH) throw new Error('API path cannot exceed 500 characters');
  if (!endpoint.startsWith('/') || endpoint.startsWith('//')) throw new Error('Must be a relative path starting with /');
  if (/[\\\r\n\t]/.test(endpoint)) throw new Error('API path contains illegal characters');
  if (endpoint.includes('://') || endpoint.includes('#')
    || /%2f|%5c|%2e|%0a|%0d|%09/i.test(endpoint)) {
    throw new Error('API path is unsafe');
  }
  const rawPath = endpoint.split('?', 1)[0];
  if (rawPath.length > 1 && rawPath.includes('//')) throw new Error('API path cannot contain double slashes');
  if (rawPath.split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new Error('API path cannot contain path traversal');
  }

  let placeholderCount = 0;
  for (let index = 0; index < endpoint.length; index += 1) {
    if (endpoint[index] !== '%') continue;
    if (endpoint.startsWith('%s', index)) {
      placeholderCount += 1;
      index += 1;
      continue;
    }
    if (!PERCENT_ESCAPE.test(endpoint.slice(index + 1, index + 3))) {
      throw new Error('API path contains illegal placeholders');
    }
    index += 2;
  }
  if (taskTemplate && placeholderCount !== 1) throw new Error('Query path must contain exactly one %s');
  if (!taskTemplate && placeholderCount > 0) throw new Error('Submit path cannot contain %s');
  return endpoint;
}

export function validateRelativeEndpoint(taskTemplate: boolean) {
  return async (_: unknown, value?: string) => {
    if (!value?.trim()) return;
    normalizeRelativeEndpoint(value, taskTemplate);
  };
}
