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
// Software rasterizers (Mesa's llvmpipe/softpipe, ANGLE's SwiftShader, the
// Windows fallback) and virtual-machine GPUs. Not "Mesa" alone: Linux reports
// real Intel/AMD GPUs as "Mesa Intel(R) UHD ...".
const SOFTWARE_RENDERER =
  /SwiftShader|llvmpipe|softpipe|Software|Microsoft Basic Render|VMware|SVGA3D|VirtualBox|VBox|virgl|Parallels/i;

// The answer doesn't change during a visit, and the page mounts two scenes:
// probe once (per force3d value, so the measuring flag still works).
let cached: { key: string | null; value: boolean } | null = null;

/** Tests only: forget the cached answer. */
export function resetCanRender3D() {
  cached = null;
}

export function canRender3D(): boolean {
  const key = new URLSearchParams(window.location.search).get('force3d');
  if (cached && cached.key === key) return cached.value;
  const value = probe(key === '1');
  cached = { key, value };
  return value;
}

function probe(force: boolean): boolean {
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
  if (!gl) return false;
  try {
    if (force) return true;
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
