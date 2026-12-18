/**
 * Run a Lambda-style (v1) Netlify function handler as a modern (v2) Netlify function.
 *
 * Why: Netlify creates v1 functions in AWS Lambda compatibility mode, where all of the site's environment
 * variables must fit in 4 KB; once the site's variables grew past that, every production deploy failed
 * ("Your environment variables exceed the 4KB limit imposed by AWS Lambda"). v2 functions have no such limit.
 *
 * Usage, at the end of a function file (which must then have no named `handler` export):
 *   export default v2(handler)        (ESM)
 *   module.exports.default = v2(module.exports.v1Handler)   (CommonJS)
 *
 * The v1 `event` is rebuilt from the Web Request (method, path, headers, query, body; a binary body is sent
 * base64 with `isBase64Encoded`), and the v1 result ({ statusCode, headers, multiValueHeaders, body,
 * isBase64Encoded }) becomes a Web Response. The v2 `context` is passed as the second argument, with the
 * request's geo/ip kept where v1 code reads them.
 */


const TEXT_TYPE = /^(?:text\/|application\/(?:json|[\w.+-]*\+json|x-www-form-urlencoded|xml|[\w.+-]*\+xml|javascript|graphql))/i

/** The v1 event for a Web Request. */
async function toV1Event(req, context = {}) {
  const url = new URL(req.url)
  const headers = {}
  const multiValueHeaders = {}
  req.headers.forEach((value, key) => {
    headers[key] = value
    multiValueHeaders[key] = key === 'set-cookie' ? [value] : value.split(/,\s*/)
  })
  const queryStringParameters = {}
  const multiValueQueryStringParameters = {}
  for (const [key, value] of url.searchParams) {
    queryStringParameters[key] = value
    ;(multiValueQueryStringParameters[key] ??= []).push(value)
  }
  let body = null
  let isBase64Encoded = false
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.body) {
    const bytes = Buffer.from(await req.arrayBuffer())
    const type = req.headers.get('content-type') || ''
    if (!type || TEXT_TYPE.test(type)) body = bytes.toString('utf8')
    else {
      body = bytes.toString('base64')
      isBase64Encoded = true
    }
  }
  return {
    httpMethod: req.method,
    path: url.pathname,
    rawUrl: req.url,
    rawQuery: url.search.replace(/^\?/, ''),
    headers,
    multiValueHeaders,
    queryStringParameters,
    multiValueQueryStringParameters,
    body,
    isBase64Encoded,
    requestContext: { identity: { sourceIp: context?.ip ?? headers['x-nf-client-connection-ip'] ?? null } },
  }
}

/** The Web Response for a v1 result. */
function toResponse(result) {
  if (result == null) return new Response(null, { status: 204 })
  if (result instanceof Response) return result
  const headers = new Headers()
  for (const [key, value] of Object.entries(result.headers ?? {})) {
    if (value !== undefined && value !== null) headers.set(key, String(value))
  }
  for (const [key, values] of Object.entries(result.multiValueHeaders ?? {})) {
    headers.delete(key)
    for (const value of Array.isArray(values) ? values : [values]) headers.append(key, String(value))
  }
  const status = Number(result.statusCode) || 200
  // A null-body status may not carry a body.
  if (status === 204 || status === 304 || result.body == null || result.body === '') return new Response(null, { status, headers })
  const body = result.isBase64Encoded ? Buffer.from(String(result.body), 'base64') : typeof result.body === 'string' ? result.body : JSON.stringify(result.body)
  return new Response(body, { status, headers })
}

function v2(handler) {
  if (typeof handler !== 'function') throw new TypeError('v2(): the v1 handler is not a function')
  return async (req, context) => toResponse(await handler(await toV1Event(req, context), context ?? {}))
}

module.exports = { v2, toV1Event, toResponse }
