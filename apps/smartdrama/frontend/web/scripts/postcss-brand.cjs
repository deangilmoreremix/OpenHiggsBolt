/**
 * The inherited stylesheets hardcode a blue/cyan accent and navy-tinted surfaces in hundreds of places.
 * At build time, turn those literals into the brand variables of assets/css/brand.css, so one build can
 * wear either product's colors without editing every component.
 */
const COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|rgba?\(\s*[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+(?:\s*[,/]\s*[\d.]+%?)?\s*\)/gi
const TEXT_PROP = /^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration-color|accent-color|(border|outline)(-[a-z]+)*)$/
const TEXT_VAR = /^--[\w-]*(accent|brand|cyan|link|mark|text|ink)[\w-]*$/
const PRIMARY_VAR = /var\(--(ui-primary|v10-primary|home-grad-btn|home-grad|gradient-(primary|accent|warm)|studio-ui-primary)\s*[,)]/

function parse(token) {
  if (token[0] === '#') {
    let hex = token.slice(1)
    if (hex.length < 6) hex = [...hex].map((c) => c + c).join('')
    const n = (i) => parseInt(hex.slice(i, i + 2), 16)
    return [n(0), n(2), n(4), hex.length === 8 ? Math.round(n(6) / 2.55) / 100 : 1]
  }
  const parts = token.match(/[\d.]+%?/g)
  const a = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : Number(parts[3])
  return [Number(parts[0]), Number(parts[1]), Number(parts[2]), a]
}

function hsl([r, g, b]) {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const l = (max + min) / 2
  const d = max - min
  if (!d) return [0, 0, l]
  const [x, y, z] = [r / 255, g / 255, b / 255]
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l]
}

/** Which brand variable replaces a literal, or null to keep it. */
function role(token, prop) {
  const [h, s, l] = hsl(parse(token))
  const background = prop.startsWith('background') || /^--[\w-]*(bg|surface|panel|modal|canvas|popover)[\w-]*$/.test(prop)
  if (h < 180 || h > 240) return null
  if (l < 0.25) {
    if (!background || s < 0.2) return null
    return l < 0.06 ? 'bg' : l < 0.095 ? 'panel' : 'card'
  }
  if (s < 0.35 || l > 0.86) return null
  if (l < 0.4) return 'deep'
  return TEXT_PROP.test(prop) || TEXT_VAR.test(prop) ? 'fg' : 'primary'
}

function replace(value, prop, found) {
  if (value.includes('url(')) return value
  return value.replace(COLOR, (token) => {
    const name = role(token, prop)
    if (!name) return token
    const alpha = parse(token)[3]
    found.push({ name, alpha })
    return alpha >= 1 ? `var(--brand-${name})` : `rgb(var(--brand-${name}-rgb) / ${alpha})`
  })
}

const plugin = () => ({
  postcssPlugin: 'aid-brand-colors',
  OnceExit(root) {
    if (/brand\.css$|node_modules/.test(root.source?.input?.file || '')) return
    root.walkRules((rule) => {
      let solid = null
      let clipped = false
      for (const decl of rule.nodes.filter((node) => node.type === 'decl')) {
        const { prop } = decl
        if (prop.endsWith('background-clip') && decl.value.includes('text')) clipped = true
        const found = []
        const usesPrimary = PRIMARY_VAR.test(decl.value)
        decl.value = replace(decl.value, prop, found)
        if (TEXT_PROP.test(prop)) decl.value = decl.value.replace(/var\(--(ui|v10)-primary\)/g, 'var(--brand-fg)')
        // A solid brand fill needs the brand's ink on it: neon and cyan cannot carry white text.
        if (/^background(-color|-image)?$/.test(prop) && !/transparent|color-mix|radial|#fff|white/i.test(decl.value)
          && (usesPrimary || found.some((f) => f.name === 'primary' && f.alpha >= 0.85))
          && found.every((f) => f.alpha >= 0.85)) solid = decl
      }
      if (!solid || clipped || /::?(before|after|-webkit|-moz)|scrollbar|track|progress|dot\b|line\b|bar\b/.test(rule.selector)) return
      rule.walkDecls('color', (decl) => { decl.remove() })
      rule.append({ prop: 'color', value: 'var(--brand-on)', important: solid.important })
    })
  },
})
plugin.postcss = true
module.exports = plugin
