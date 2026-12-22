import * as THREE from 'three';

/**
 * The garage's polished floor. On High the room is drawn once more from below the floor into a small
 * picture, and the floor shows that picture back, softened by how rough the concrete is there and
 * stronger at a glancing angle. Without a mirror (Medium and Low) it is plain lit concrete.
 *
 * `patch` goes on the floor's own material, so it keeps its light, shadows and grain.
 */
export class FloorMirror {
  private readonly target = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
  private readonly cam = new THREE.PerspectiveCamera();
  private readonly uniforms = {
    uMirror: { value: this.target.texture },
    uMirrorM: { value: new THREE.Matrix4() },
    uMirrorK: { value: 0 },
  };
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly dir = new THREE.Vector3();

  patch(mat: THREE.Material): void {
    const prev = mat.onBeforeCompile.bind(mat);
    const prevKey = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = (shader, gl) => {
      prev(shader, gl);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uMirrorM;\nvarying vec4 vMirror;\nvarying vec3 vMirrorW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMirrorW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvMirror = uMirrorM * vec4(vMirrorW, 1.0);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uMirror;\nuniform float uMirrorK;\nvarying vec4 vMirror;\nvarying vec3 vMirrorW;')
        .replace('#include <opaque_fragment>', `if (uMirrorK > 0.0) {
    vec3 mv = normalize(cameraPosition - vMirrorW);
    float fres = 0.1 + 0.9 * pow(1.0 - clamp(mv.y, 0.0, 1.0), 4.0);
    // Worn patches in the polish blur and break the picture.
    vec2 mq = vMirrorW.xz * 0.9;
    float wear = 0.5 + 0.25 * sin(mq.x * 2.1 + sin(mq.y * 1.7) * 1.6) + 0.25 * sin(mq.y * 2.9 + sin(mq.x * 1.3) * 2.0);
    vec2 muv = vMirror.xy / vMirror.w;
    float lod = 1.6 + wear * 1.8;
    vec2 spread = vec2(0.0016, 0.004) * (1.0 + wear * 2.0);
    vec3 pic = textureLod(uMirror, muv, lod).rgb * 0.4 + textureLod(uMirror, muv + spread, lod).rgb * 0.3 + textureLod(uMirror, muv - spread, lod).rgb * 0.3;
    outgoingLight = outgoingLight * (1.0 - fres * 0.35 * uMirrorK) + min(pic, vec3(4.0)) * fres * uMirrorK * (0.85 - wear * 0.35);
  }
  #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `${prevKey()}|mirror`;
  }

  /** Draws the room as seen from under the floor at height 0. `hide` is the floor itself. */
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D): void {
    const v = this.cam;
    camera.updateMatrixWorld();
    // The camera's own frame, mirrored in y (and in its x, so the picture stays right-handed).
    v.matrixAutoUpdate = false;
    const m = v.matrixWorld.copy(camera.matrixWorld);
    const e = m.elements;
    e[1] *= -1;
    e[5] *= -1;
    e[9] *= -1;
    e[13] *= -1;
    // Flip x back: a mirror image in y alone would turn every triangle inside out.
    e[0] *= -1;
    e[1] *= -1;
    e[2] *= -1;
    v.matrixWorldInverse.copy(m).invert();
    v.matrixWorldAutoUpdate = false;
    v.projectionMatrix.copy(camera.projectionMatrix);
    // x runs the other way, so an off-centre view must shift the other way too.
    v.projectionMatrix.elements[8] *= -1;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    this.uniforms.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    // Cut everything below the floor off with the near plane.
    this.plane.setFromNormalAndCoplanarPoint(this.dir.set(0, 1, 0), v.position.set(0, 0.002, 0)).applyMatrix4(v.matrixWorldInverse);
    const c = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = v.projectionMatrix.elements;
    const q = this.q;
    q.x = (Math.sign(c.x) + p[8]!) / p[0]!;
    q.y = (Math.sign(c.y) + p[9]!) / p[5]!;
    q.z = -1;
    q.w = (1 + p[10]!) / p[14]!;
    c.multiplyScalar(2 / c.dot(q));
    p[2] = c.x;
    p[6] = c.y;
    p[10] = c.z + 1;
    p[14] = c.w;

    const was = gl.getRenderTarget();
    const auto = gl.shadowMap.autoUpdate;
    const seen = hide.visible;
    hide.visible = false;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(this.target);
    gl.clear();
    gl.render(scene, v);
    gl.setRenderTarget(was);
    gl.shadowMap.autoUpdate = auto;
    hide.visible = seen;
    this.uniforms.uMirrorK.value = 1;
  }

  /** Gives its picture's memory back; the next render makes it again. */
  free(): void {
    this.off();
    this.target.dispose();
  }

  /** No mirror this frame: plain concrete. */
  off(): void {
    this.uniforms.uMirrorK.value = 0;
  }
}
