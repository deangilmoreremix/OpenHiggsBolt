/**
 * Whether this browser should draw the landing page's Three.js scenes.
 *
 * Needs WebGL 2 (three r163+ renders with WebGL 2 only), a hardware renderer
 * (software WebGL such as SwiftShader or llvmpipe draws every frame on the CPU
 * and blocks the page), and more than 4 CPU cores and 4 GB of memory where the
 * browser reports them. Everyone else keeps the CSS backdrop.
 *
 * `?force3d=1` skips the device check (not the WebGL 2 check), for measuring
 * the scenes on a test machine.
 */
const SOFTWARE_RENDERER = /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render/i;

export function canRender3D(): boolean {
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
  if (!gl) return false;
  try {
    if (new URLSearchParams(window.location.search).get('force3d') === '1') return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    if (SOFTWARE_RENDERER.test(renderer)) return false;
    const cores = navigator.hardwareConcurrency;
    if (cores && cores <= 4) return false;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    if (memory && memory <= 4) return false;
    return true;
  } finally {
    // Free the probe context right away (browsers cap live WebGL contexts).
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
