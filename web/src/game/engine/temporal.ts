import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { ScreenHistory } from "./shading.ts";

/**
 * What High keeps from one frame to the next: a sub-pixel camera shift each frame, how far every pixel moved
 * (velocity), a resolved picture built up over frames (temporal anti-aliasing), and a short shutter (motion blur).
 *
 * The resolved picture carries its linear depth in alpha. That is what contact shadows and reflections march through
 * in the next frame (engine/shading.ts), and how motion blur keeps a still figure from smearing into what is behind it.
 */

/** Radical inverse: the low-discrepancy sequence the camera shift walks through. */
export function halton(i: number, base: number) {
  let f = 1, r = 0;
  for (let n = i; n > 0; n = Math.floor(n / base)) {
    f /= base;
    r += f * (n % base);
  }
  return r;
}

const JITTERS = 16;
/** The shift for frame `n`, in pixels, each axis within half a pixel. */
export const jitterAt = (n: number): [number, number] => [halton((n % JITTERS) + 1, 2) - 0.5, halton((n % JITTERS) + 1, 3) - 0.5];

/**
 * How much of a frame's motion the shutter sees: a fixed exposure time, so a slow frame does not smear further
 * than a fast one. Zero for a frozen clock.
 */
export const SHUTTER_SECONDS = 1 / 110;
export const shutterShare = (dt: number, amount: number) => (dt > 0 ? amount * Math.min(1, SHUTTER_SECONDS / dt) : 0);

/** Further than this in one frame is a cut (teleport, respawn, new view), not motion. */
const CUT_METRES = 3;
const FAR_SKINNED = 55;

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const LINEAR_DEPTH = `
  uniform sampler2D tDepth; uniform vec2 uNearFar;
  float linearDepth( float d ) { return uNearFar.x * uNearFar.y / ( uNearFar.y - d * ( uNearFar.y - uNearFar.x ) ); }`;

/** Motion of the still world, from the depth and the camera alone. */
const CAMERA_FRAG = `
  ${LINEAR_DEPTH}
  uniform mat4 uViewToLast; uniform vec2 uTan; uniform vec2 uJitter;
  varying vec2 vUv;
  void main() {
    vec2 ndc = vUv * 2.0 - 1.0 - uJitter;
    float z = linearDepth( texture2D( tDepth, vUv ).r );
    vec4 last = uViewToLast * vec4( ndc * uTan * z, - z, 1.0 );
    gl_FragColor = vec4( last.w > 0.0 ? ( ndc - last.xy / last.w ) * 0.5 : vec2( 0.0 ), 0.0, 1.0 );
  }`;

/** Motion of a thing that moved: drawn again only where it is the surface the picture shows. */
const OBJECT_VERT = `
  #include <common>
  #include <morphtarget_pars_vertex>
  #include <skinning_pars_vertex>
  uniform mat4 uNow; uniform mat4 uLast;
  varying vec4 vNow; varying vec4 vLast;
  #ifdef USE_SKINNING
    uniform highp sampler2D uLastBones;
    mat4 lastBone( const in float i ) {
      int size = textureSize( uLastBones, 0 ).x;
      int j = int( i ) * 4;
      ivec2 p = ivec2( j % size, j / size );
      return mat4( texelFetch( uLastBones, p, 0 ), texelFetch( uLastBones, p + ivec2( 1, 0 ), 0 ), texelFetch( uLastBones, p + ivec2( 2, 0 ), 0 ), texelFetch( uLastBones, p + ivec2( 3, 0 ), 0 ) );
    }
  #endif
  void main() {
    vec3 transformed = position;
    #include <morphtarget_vertex>
    vec4 last = vec4( transformed, 1.0 );
    #ifdef USE_SKINNING
      #include <skinbase_vertex>
      #include <skinning_vertex>
      last = lastBone( skinIndex.x ) * skinVertex * skinWeight.x + lastBone( skinIndex.y ) * skinVertex * skinWeight.y
        + lastBone( skinIndex.z ) * skinVertex * skinWeight.z + lastBone( skinIndex.w ) * skinVertex * skinWeight.w;
    #endif
    vNow = uNow * vec4( transformed, 1.0 );
    vLast = uLast * last;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( transformed, 1.0 );
  }`;
const OBJECT_FRAG = `
  ${LINEAR_DEPTH}
  varying vec4 vNow; varying vec4 vLast;
  void main() {
    float z = linearDepth( gl_FragCoord.z );
    if ( abs( z - linearDepth( texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r ) ) > 0.03 + 0.012 * z ) discard;
    gl_FragColor = vec4( vLast.w > 0.0 ? ( vNow.xy / vNow.w - vLast.xy / vLast.w ) * 0.5 : vec2( 0.0 ), 0.0, 1.0 );
  }`;

const RESOLVE_FRAG = `
  ${LINEAR_DEPTH}
  uniform sampler2D tDiffuse; uniform sampler2D tVelocity; uniform sampler2D tHistory;
  uniform vec2 uSize; uniform float uKeep;
  varying vec2 vUv;
  // weigh by brightness so one hot sparkle cannot own the average, and compare in luma/chroma so the clip box is tight
  vec3 pack( vec3 c ) {
    c /= 1.0 + max( c.r, max( c.g, c.b ) );
    return vec3( dot( c, vec3( 0.25, 0.5, 0.25 ) ), dot( c, vec3( 0.5, 0.0, - 0.5 ) ), dot( c, vec3( - 0.25, 0.5, - 0.25 ) ) );
  }
  vec3 unpack( vec3 y ) {
    vec3 c = max( vec3( y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z ), vec3( 0.0 ) );
    return c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 1e-3 );
  }
  // five-tap bicubic: history is resampled every frame, and a bilinear read would blur a little more each time
  vec3 sharpHistory( vec2 uv ) {
    vec2 p = uv * uSize;
    vec2 c = floor( p - 0.5 ) + 0.5;
    vec2 f = p - c;
    vec2 w0 = f * ( - 0.5 + f * ( 1.0 - 0.5 * f ) );
    vec2 w1 = 1.0 + f * f * ( - 2.5 + 1.5 * f );
    vec2 w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) );
    vec2 w3 = f * f * ( - 0.5 + 0.5 * f );
    vec2 w12 = w1 + w2;
    vec2 t0 = ( c - 1.0 ) / uSize, t3 = ( c + 2.0 ) / uSize, t12 = ( c + w2 / w12 ) / uSize;
    vec4 s = vec4( texture2D( tHistory, t12 ).rgb, 1.0 ) * w12.x * w12.y
      + vec4( texture2D( tHistory, vec2( t12.x, t0.y ) ).rgb, 1.0 ) * w12.x * w0.y
      + vec4( texture2D( tHistory, vec2( t0.x, t12.y ) ).rgb, 1.0 ) * w0.x * w12.y
      + vec4( texture2D( tHistory, vec2( t3.x, t12.y ) ).rgb, 1.0 ) * w3.x * w12.y
      + vec4( texture2D( tHistory, vec2( t12.x, t3.y ) ).rgb, 1.0 ) * w12.x * w3.y;
    return max( s.rgb / s.a, vec3( 0.0 ) );
  }
  void main() {
    ivec2 at = ivec2( gl_FragCoord.xy );
    ivec2 top = ivec2( uSize ) - 1;
    vec3 here = texelFetch( tDiffuse, at, 0 ).rgb;
    float z = linearDepth( texelFetch( tDepth, at, 0 ).r );
    vec3 now = pack( here ), m1 = vec3( 0.0 ), m2 = vec3( 0.0 );
    float near = 2.0;
    ivec2 nearAt = at;
    for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
      ivec2 q = clamp( at + ivec2( x, y ), ivec2( 0 ), top );
      vec3 s = pack( texelFetch( tDiffuse, q, 0 ).rgb );
      m1 += s; m2 += s * s;
      float d = texelFetch( tDepth, q, 0 ).r;
      if ( d < near ) { near = d; nearAt = q; }
    }
    // an edge moves with whatever is in front
    vec2 vel = texelFetch( tVelocity, nearAt, 0 ).rg;
    vec2 uv = vUv - vel;
    if ( uKeep <= 0.0 || any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) ) {
      gl_FragColor = vec4( here, z );
      return;
    }
    m1 /= 9.0; m2 /= 9.0;
    float moving = clamp( length( vel * uSize ) / 12.0, 0.0, 1.0 );
    vec3 box = sqrt( max( m2 - m1 * m1, vec3( 0.0 ) ) ) * mix( 1.4, 0.9, moving ) + 1e-4;
    vec3 old = pack( sharpHistory( uv ) );
    vec3 off = abs( ( old - m1 ) / box );
    old = m1 + ( old - m1 ) / max( 1.0, max( off.x, max( off.y, off.z ) ) );
    gl_FragColor = vec4( unpack( mix( now, old, uKeep * mix( 1.0, 0.86, moving ) ) ), z );
  }`;

const SHUTTER_FRAG = `
  uniform sampler2D tDiffuse; uniform sampler2D tVelocity; uniform vec2 uSize; uniform float uShare; uniform float uPhase;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D( tDiffuse, vUv );
    vec2 v = texture2D( tVelocity, vUv ).rg * uShare;
    float len = length( v * uSize );
    // never longer than a fiftieth of the picture's height: motion should be felt, not lost
    v *= min( 1.0, uSize.y * 0.02 / max( len, 1e-3 ) );
    vec3 sum = c.rgb;
    if ( len > 0.75 ) {
      float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + uPhase * 5.588238, vec2( 0.06711056, 0.00583715 ) ) ) );
      float w = 1.0;
      for ( int i = 0; i < 8; i ++ ) {
        vec4 s = texture2D( tDiffuse, clamp( vUv + v * ( ( float( i ) + j ) / 8.0 - 0.5 ), 0.0, 1.0 ) );
        // something nearer (the player, usually still on screen) must not bleed into the moving ground behind it
        float k = smoothstep( 0.86, 0.96, s.a / max( c.a, 1e-3 ) );
        sum += s.rgb * k;
        w += k;
      }
      sum /= w;
    }
    gl_FragColor = vec4( sum, 1.0 );
  }`;

type Drawn = { world: THREE.Matrix4; frame: number };
type Bones = { tex: THREE.DataTexture; data: Float32Array; frame: number };
/** three's skeleton keeps its matrices in the array behind its bone texture. */
type SkeletonData = THREE.Skeleton & { boneMatrices: Float32Array | null; boneTexture: THREE.DataTexture | null };

const quadMat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export function createTemporal(scene: THREE.Scene, camera: THREE.PerspectiveCamera, depth: THREE.DepthTexture) {
  const half = { type: THREE.HalfFloatType, depthBuffer: false };
  let velocityRT: THREE.WebGLRenderTarget | null = null;
  let resolved: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  let width = 1, height = 1;
  let frame = 0;
  let valid = false;
  let share = 0;
  let amount = 1;

  const nearFar = { value: new THREE.Vector2() };
  const tDepth = { value: depth };
  const size = { value: new THREE.Vector2(1, 1) };
  const cameraMat = quadMat(CAMERA_FRAG, { tDepth, uNearFar: nearFar, uViewToLast: { value: new THREE.Matrix4() }, uTan: { value: new THREE.Vector2() }, uJitter: { value: new THREE.Vector2() } });
  const resolveMat = quadMat(RESOLVE_FRAG, { tDepth, uNearFar: nearFar, tDiffuse: { value: null }, tVelocity: { value: null }, tHistory: { value: null }, uSize: size, uKeep: { value: 0 } });
  const shutterMat = quadMat(SHUTTER_FRAG, { tDiffuse: { value: null }, tVelocity: { value: null }, uSize: size, uShare: { value: 0 }, uPhase: { value: 0 } });
  const objectMat = () => new THREE.ShaderMaterial({
    vertexShader: OBJECT_VERT, fragmentShader: OBJECT_FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tDepth, uNearFar: nearFar, uNow: { value: new THREE.Matrix4() }, uLast: { value: new THREE.Matrix4() }, uLastBones: { value: null } },
  });
  const rigidMat = objectMat(), skinnedMat = objectMat();

  // the plain (unshifted) camera, now and last frame, in double precision
  const plainProjection = new THREE.Matrix4(), plainInverse = new THREE.Matrix4();
  const nowVP = new THREE.Matrix4(), lastVP = new THREE.Matrix4();
  const lastPos = new THREE.Vector3(), lastDir = new THREE.Vector3(), pos = new THREE.Vector3(), dir = new THREE.Vector3();
  const drawn = new WeakMap<THREE.Object3D, Drawn>();
  const bones = new Map<THREE.Skeleton, Bones>();
  const m = new THREE.Matrix4();
  const moving: THREE.Object3D[] = [];
  let shifted = false;

  const moved = (a: THREE.Matrix4, b: THREE.Matrix4) => {
    for (let i = 0; i < 16; i++) if (Math.abs(a.elements[i] - b.elements[i]) > 1e-5) return true;
    return false;
  };
  const jumped = (a: THREE.Matrix4, b: THREE.Matrix4) =>
    Math.hypot(a.elements[12] - b.elements[12], a.elements[13] - b.elements[13], a.elements[14] - b.elements[14]) > CUT_METRES;

  function lastBones(skeleton: SkeletonData): Bones | null {
    if (!skeleton.boneMatrices || !skeleton.boneTexture) return null;
    let b = bones.get(skeleton);
    if (b && b.data.length !== skeleton.boneMatrices.length) {
      b.tex.dispose();
      b = undefined;
    }
    if (!b) {
      const { width: w, height: h } = skeleton.boneTexture.image as { width: number; height: number };
      const data = new Float32Array(skeleton.boneMatrices.length);
      b = { data, tex: new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType), frame: -1 };
      bones.set(skeleton, b);
    }
    return b;
  }

  /** Redraw what moved on its own, in the picture's draw order, writing how far each of its pixels came. */
  function drawMoving(renderer: THREE.WebGLRenderer) {
    const list = renderer.renderLists.get(scene, 0).opaque as unknown as { object: THREE.Mesh; geometry: THREE.BufferGeometry; material: THREE.Material; group: Parameters<THREE.WebGLRenderer["renderBufferDirect"]>[5] }[];
    const touched: Bones[] = [];
    for (const { object, geometry, material, group } of list) {
      // instances and shader-deformed things (grass, crowds, the companion's coat) keep the camera's own motion
      if (!object.isMesh || (object as unknown as THREE.InstancedMesh).isInstancedMesh || !material.depthWrite || (material as THREE.ShaderMaterial).isShaderMaterial) continue;
      const skin = (object as THREE.SkinnedMesh).isSkinnedMesh ? (object as THREE.SkinnedMesh) : null;
      const world = object.matrixWorld;
      let was = drawn.get(object);
      if (!was) drawn.set(object, was = { world: world.clone(), frame: -1 });
      const known = was.frame === frame - 1 || was.frame === frame;
      if (known && !jumped(world, was.world)) {
        if (skin) {
          const b = Math.hypot(world.elements[12] - pos.x, world.elements[14] - pos.z) < FAR_SKINNED ? lastBones(skin.skeleton as SkeletonData) : null;
          if (b) {
            if (b.frame === frame - 1) {
              const u = skinnedMat.uniforms;
              u.uNow.value.multiplyMatrices(nowVP, world);
              // an attached skin's bones are already in world space; a detached one's sit in its bind space
              u.uLast.value.copy(lastVP);
              if (skin.bindMode !== "attached") u.uLast.value.multiply(m.multiplyMatrices(was.world, skin.bindMatrixInverse));
              u.uLastBones.value = b.tex;
              skinnedMat.uniformsNeedUpdate = true;
              renderer.renderBufferDirect(camera, velocityScene, geometry, skinnedMat, object, group);
            }
            if (!touched.includes(b)) touched.push(b);
          }
        } else if (moved(world, was.world)) {
          rigidMat.uniforms.uNow.value.multiplyMatrices(nowVP, world);
          rigidMat.uniforms.uLast.value.multiplyMatrices(lastVP, was.world);
          rigidMat.uniformsNeedUpdate = true;
          renderer.renderBufferDirect(camera, velocityScene, geometry, rigidMat, object, group);
        }
      } else if (skin) {
        const b = lastBones(skin.skeleton as SkeletonData);
        if (b && !touched.includes(b)) touched.push(b);
      }
      moving.push(object);
    }
    // remember this frame's pose only once everything sharing it has been drawn
    for (const o of moving) {
      const was = drawn.get(o)!;
      was.world.copy(o.matrixWorld);
      was.frame = frame;
      const sk = (o as THREE.SkinnedMesh).isSkinnedMesh ? ((o as THREE.SkinnedMesh).skeleton as SkeletonData) : null;
      const b = sk && bones.get(sk);
      if (b && b.frame !== frame && touched.includes(b)) {
        b.data.set(sk.boneMatrices!);
        b.tex.needsUpdate = true;
        b.frame = frame;
      }
    }
    moving.length = 0;
    if (frame % 120 === 0) for (const [k, b] of bones) if (frame - b.frame > 120) {
      b.tex.dispose();
      bones.delete(k);
    }
  }

  // one full-screen triangle for the camera's motion; the moving things are drawn on top inside the same render call
  const quad = new FullScreenQuad(cameraMat);
  const velocityScene = new THREE.Scene();
  const tri = new THREE.Mesh((quad as unknown as { _mesh: THREE.Mesh })._mesh.geometry, cameraMat);
  tri.frustumCulled = false;
  velocityScene.add(tri);
  velocityScene.onAfterRender = (renderer) => drawMoving(renderer as THREE.WebGLRenderer);

  function alloc() {
    if (velocityRT) return;
    velocityRT = new THREE.WebGLRenderTarget(width, height, { ...half, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    resolved = [new THREE.WebGLRenderTarget(width, height, half), new THREE.WebGLRenderTarget(width, height, half)];
    valid = false;
  }

  class VelocityPass extends Pass {
    needsSwap = false;
    render(renderer: THREE.WebGLRenderer) {
      alloc();
      const u = cameraMat.uniforms;
      u.uViewToLast.value.copy(api.history.viewToLast);
      u.uTan.value.set(1 / plainProjection.elements[0], 1 / plainProjection.elements[5]);
      renderer.setRenderTarget(velocityRT);
      renderer.render(velocityScene, camera);
    }
  }
  class ResolvePass extends Pass {
    needsSwap = false;
    render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
      alloc();
      const [old, next] = resolved!;
      const u = resolveMat.uniforms;
      u.tDiffuse.value = read.texture;
      u.tVelocity.value = velocityRT!.texture;
      u.tHistory.value = old.texture;
      u.uKeep.value = valid ? 0.92 : 0;
      quad.material = resolveMat;
      renderer.setRenderTarget(next);
      quad.render(renderer);
      resolved = [next, old]; // [0] is always the newest
      api.history.texture = next.texture;
      valid = true;
    }
  }
  class ShutterPass extends Pass {
    render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
      const u = shutterMat.uniforms;
      u.tDiffuse.value = resolved![0].texture;
      u.tVelocity.value = velocityRT!.texture;
      u.uShare.value = share;
      u.uPhase.value = frame % 32;
      quad.material = shutterMat;
      renderer.setRenderTarget(write);
      quad.render(renderer);
    }
  }

  const api = {
    velocity: new VelocityPass() as Pass,
    resolve: new ResolvePass() as Pass,
    shutter: new ShutterPass() as Pass,
    history: { texture: null as unknown as THREE.Texture, width: 1, height: 1, viewToLast: new THREE.Matrix4(), frame: 0 } as ScreenHistory,
    /** true when last frame's picture may be read this frame */
    get ready() {
      return valid;
    },
    /** 0 turns the shutter off (reduced motion, or the player's choice); the pass then only copies. */
    setMotionBlur(v: number) {
      amount = v;
    },
    setSize(w: number, h: number) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      velocityRT?.setSize(w, h);
      for (const t of resolved ?? []) t.setSize(w, h);
      valid = false;
    },
    /** A camera cut: start the picture again rather than blend two places. */
    cut() {
      valid = false;
    },
    /** Shift the camera by part of a pixel. Always paired with `end`, so nothing outside the picture sees the shift. */
    begin(dt: number) {
      frame++;
      camera.updateMatrixWorld();
      plainProjection.copy(camera.projectionMatrix);
      plainInverse.copy(camera.projectionMatrixInverse);
      nowVP.multiplyMatrices(plainProjection, camera.matrixWorldInverse);
      pos.setFromMatrixPosition(camera.matrixWorld);
      dir.set(0, 0, -1).transformDirection(camera.matrixWorld);
      if (pos.distanceTo(lastPos) > CUT_METRES || dir.dot(lastDir) < 0.5) valid = false;
      if (!valid) lastVP.copy(nowVP);
      lastPos.copy(pos);
      lastDir.copy(dir);
      share = shutterShare(dt, amount);
      const h = api.history;
      h.width = width;
      h.height = height;
      h.frame = frame;
      // camera-relative, so a pixel a kilometre off does not lose its place to rounding
      h.viewToLast.multiplyMatrices(lastVP, camera.matrixWorld);
      const [jx, jy] = jitterAt(frame);
      const nx = (jx * 2) / width, ny = (jy * 2) / height;
      cameraMat.uniforms.uJitter.value.set(nx, ny);
      size.value.set(width, height);
      nearFar.value.set(camera.near, camera.far);
      camera.projectionMatrix.elements[8] -= nx;
      camera.projectionMatrix.elements[9] -= ny;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      shifted = true;
    },
    end() {
      if (!shifted) return;
      shifted = false;
      camera.projectionMatrix.copy(plainProjection);
      camera.projectionMatrixInverse.copy(plainInverse);
      lastVP.copy(nowVP);
    },
    /** Give the memory back when the tier no longer uses it. */
    release() {
      velocityRT?.dispose();
      for (const t of resolved ?? []) t.dispose();
      for (const b of bones.values()) b.tex.dispose();
      bones.clear();
      velocityRT = null;
      resolved = null;
      valid = false;
    },
  };
  return api;
}
