// Renderers that draw on the CPU: no GPU, or hardware acceleration off. Every 3D frame would cost the main thread.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** Whether to draw the rig live. Without a real GPU, or with Data Saver on, the stills do the job and every control still works. */
export function canDrawRig(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData || (nav.deviceMemory !== undefined && nav.deviceMemory < 3)) return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !SOFTWARE.test(renderer);
  } catch {
    return false;
  }
}
