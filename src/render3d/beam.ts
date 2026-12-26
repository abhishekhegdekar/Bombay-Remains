import * as THREE from 'three';

/**
 * A soft volumetric light cone: headlights cutting through the dark, brighter in rain and fog.
 * One additive mesh, faded along its length, at its edges and down to the ground (or its cone would
 * draw a hard oval on the road), so it costs a single cheap draw.
 */
const VERT = /* glsl */ `
uniform float uLen;
varying float vAlong;
varying float vEdge;
varying float vHigh;
void main() {
  vAlong = clamp(position.z / uLen, 0.0, 1.0);
  vHigh = (modelMatrix * vec4(position, 1.0)).y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vEdge = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}
`;
const FRAG = /* glsl */ `
uniform vec3 uColour;
uniform float uStrength;
varying float vAlong;
varying float vEdge;
varying float vHigh;
void main() {
  float fade = pow(1.0 - vAlong, 1.6) * smoothstep(0.0, 0.3, vAlong) * smoothstep(0.02, 0.7, vHigh);
  float a = uStrength * fade * pow(vEdge, 2.6);
  gl_FragColor = vec4(uColour * a, 1.0);
  #include <colorspace_fragment>
}
`;

export class LightBeam {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor(len = 13, spread = 3.2, colour = '#fff1c8') {
    // A cone with its tip at the origin, opening along +z.
    const geo = new THREE.ConeGeometry(spread, len, 40, 1, true);
    geo.translate(0, -len / 2, 0);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uLen: { value: len }, uColour: { value: new THREE.Color(colour) }, uStrength: { value: 0.12 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  /** Points the beam from `from` toward `to`. */
  aim(from: THREE.Vector3, to: THREE.Vector3): void {
    this.mesh.position.copy(from);
    this.mesh.lookAt(to);
  }

  set strength(k: number) {
    this.mat.uniforms.uStrength!.value = k;
  }
}
