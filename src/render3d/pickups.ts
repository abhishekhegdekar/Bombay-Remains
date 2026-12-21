import type * as THREE from 'three';

/**
 * See-through pickups for the low views.
 *
 * From the chase and cockpit eyes a coin 15 m ahead hangs exactly where the road behind it should
 * be. There coins turn to see-through gold: about half opacity in the stretch where you read the
 * road, solid again far off (where they are small and mark the line to follow), and gone in the
 * last few metres before the bonnet. In the top view nothing changes.
 */
export interface PickupFade {
  uniforms: { uLow: { value: number } };
  apply(mat: THREE.Material): void;
}

export function pickupFade(): PickupFade {
  const uniforms = { uLow: { value: 0 } };
  return {
    uniforms,
    apply(mat: THREE.Material): void {
      mat.transparent = true;
      mat.onBeforeCompile = (s) => {
        s.uniforms.uLow = uniforms.uLow;
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uLow;')
          .replace(
            '#include <dithering_fragment>',
            `#include <dithering_fragment>
            {
              float dz = vViewPosition.z;
              float ghost = 1.0 - 0.5 * (1.0 - smoothstep(26.0, 48.0, dz));
              float near = smoothstep(2.5, 6.0, dz);
              gl_FragColor.a *= mix(1.0, ghost * near, uLow);
            }`,
          );
      };
      mat.customProgramCacheKey = () => 'pickup-fade-1';
    },
  };
}
