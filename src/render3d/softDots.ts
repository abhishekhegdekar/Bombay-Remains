import type * as THREE from 'three';

/** Dust, embers and snow as soft round specks: a plain point is a hard little square. */
export function softDots<T extends THREE.PointsMaterial>(m: T, near = 0): T {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5));\nif (diffuseColor.a < 0.004) discard;',
    );
    // Specks drifting right past the lens would show as big glowing discs: they fade out first.
    if (near > 0) shader.vertexShader = shader.vertexShader.replace('#include <logdepthbuf_vertex>', `gl_PointSize *= smoothstep(${(near * 0.6).toFixed(2)}, ${(near * 1.4).toFixed(2)}, -mvPosition.z);\n#include <logdepthbuf_vertex>`);
  };
  m.customProgramCacheKey = () => `soft-dots${near}`;
  return m;
}
