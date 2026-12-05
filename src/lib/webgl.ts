/**
 * Returns true when the browser can create a WebGL context.
 * `?webgl=0` forces the fallback for the rest of the browser session (`?webgl=1` clears it),
 * so it survives in-app navigation that drops the query string.
 */
export function hasWebGL(): boolean {
  if (typeof window === 'undefined') return false
  const flag = new URLSearchParams(window.location.search).get('webgl')
  try {
    if (flag === '0') sessionStorage.setItem('mc-webgl-off', '1')
    if (flag === '1') sessionStorage.removeItem('mc-webgl-off')
    if (sessionStorage.getItem('mc-webgl-off')) return false
  } catch {
    if (flag === '0') return false
  }
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return false
    ;(gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
