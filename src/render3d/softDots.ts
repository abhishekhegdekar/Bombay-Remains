import type * as THREE from 'three';

/** Dust, embers and snow as soft round specks: a plain point is a hard little square. */
export function softDots<T extends THREE.PointsMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5));\nif (diffuseColor.a < 0.004) discard;',
    );
  };
  m.customProgramCacheKey = () => 'soft-dots';
  return m;
}
