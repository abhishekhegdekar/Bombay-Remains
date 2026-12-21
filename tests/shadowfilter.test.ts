import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { installShadowFilter, SHADOW_TAPS } from '../src/render3d/shadows';

describe('steady shadow edges', () => {
  it('turns PCF into a fixed tap pattern with a fade at the edge of the shadow box', () => {
    installShadowFilter();
    installShadowFilter();
    const s = (THREE.ShaderChunk as unknown as Record<string, string>).shadowmap_pars_fragment!;
    const start = s.indexOf('float getShadow( sampler2DShadow shadowMap');
    const pcf = s.slice(start, s.indexOf('#elif', start));
    expect(pcf).not.toContain('interleavedGradientNoise( gl_FragCoord.xy )');
    expect(pcf).toContain(`i < ${SHADOW_TAPS}`);
    expect(pcf).toContain('brFade');
    // Patched once only.
    expect(pcf.split('brFade = ').length).toBe(2);
    // The other filters are left alone.
    expect(s.slice(s.indexOf('#elif', start))).toContain('interleavedGradientNoise( gl_FragCoord.xy )');
  });
});
