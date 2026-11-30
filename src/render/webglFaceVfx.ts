import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { DOMAIN_METADATA, DomainId, FaceData } from '../types/domain';

// Vertex Shader for 3D Face Mesh
const FACE_MESH_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition; // 3D landmark normalized [0..1]
layout(location = 1) in vec2 aUv;       // Canonical face UV [0..1]

uniform vec2 uViewport;

out vec2 vUv;
out vec2 vScreenUv;
out float vDepth;

void main() {
  vUv = aUv;
  vScreenUv = aPosition.xy;
  vDepth = aPosition.z;

  // Convert normalized screen coords [0..1] to WebGL clip space [-1..1]
  vec2 clipPos = vec2(aPosition.x * 2.0 - 1.0, 1.0 - aPosition.y * 2.0);
  gl_Position = vec4(clipPos, aPosition.z, 1.0);
}
`;

// Fragment Shader with Skin-Integrated Blending
const FACE_MESH_FS = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vScreenUv;
in float vDepth;

uniform sampler2D uWebcam;
uniform sampler2D uHairMask;
uniform sampler2D uDetailTex;
uniform int uDomainId;
uniform float uTransformProgress;
uniform float uTime;
uniform vec3 uAccentColor;
uniform vec2 uCoverScale;
uniform vec2 uCoverOffset;
uniform bool uHasMask;

out vec4 fragColor;

void main() {
  // vScreenUv is top-down [0..1] in mirrored, cover-cropped canvas space.
  // Convert to uWebcam UV (Y-flipped on upload, unmirrored, uncropped):
  vec2 mirroredScreen = vec2(1.0 - vScreenUv.x, 1.0 - vScreenUv.y);
  vec2 webcamUv = clamp((mirroredScreen - uCoverOffset) / max(uCoverScale, vec2(0.001)), 0.0, 1.0);
  vec2 hairUv = vec2(webcamUv.x, 1.0 - webcamUv.y);

  // Sample webcam base color at this face vertex
  vec4 webcamColor = texture(uWebcam, webcamUv);
  float lum = dot(webcamColor.rgb, vec3(0.299, 0.587, 0.114));

  // Sample real hair mask (if segmentation enabled)
  float hair = uHasMask ? texture(uHairMask, hairUv).r : 0.0;
  // Scars and forehead tattoos naturally tuck behind real hair strands
  float skinVisibility = clamp(1.0 - hair * 1.8, 0.0, 1.0);

  // Sample pre-generated procedural UV detail texture
  vec4 detail = texture(uDetailTex, vUv);
  float detailAlpha = detail.a * uTransformProgress * skinVisibility;

  if (detailAlpha < 0.005) {
    discard;
  }

  vec3 finalColor = webcamColor.rgb;

  // Skin-Integrated Blending: Never paint flat opaque colors.
  // Multiply out luminance and micro-contrast so real pores and bone structure show through.
  if (uDomainId == 2) {
    // SUKUNA: Deep ink-in-skin tattoo markings
    // Multiplied by skin luminance so skin texture and shadows show through the ink
    vec3 inkShading = detail.rgb * (0.35 + 0.65 * lum);
    // Multiply blend for authentic tattoo appearance
    vec3 tattooBlend = webcamColor.rgb * inkShading * 1.5;
    // Emissive crimson secondary eyes if red channel dominates
    if (detail.r > 0.4 && detail.g < 0.15 && detail.b < 0.15) {
      vec3 glowingEye = detail.rgb * (1.2 + 0.4 * sin(uTime * 4.0));
      tattooBlend = mix(tattooBlend, glowingEye, 0.85);
    }
    finalColor = mix(webcamColor.rgb, tattooBlend, detailAlpha);

  } else if (uDomainId == 7) {
    // KENJAKU: Realistic beveled forehead suture scar
    // Detail RGB has highlight, crease shadow, and dark surgical thread
    vec3 sutureShaded = detail.rgb * (0.45 + 0.55 * lum);
    // Bevel shading: dark incision crease + raised skin highlight
    finalColor = mix(webcamColor.rgb, sutureShaded, detailAlpha);

  } else if (uDomainId == 6) {
    // MAHITO: 3D patchwork sutures with skin dimple shadows
    vec3 stitchShaded = detail.rgb * (0.4 + 0.6 * lum);
    finalColor = mix(webcamColor.rgb, stitchShaded, detailAlpha);

  } else if (uDomainId == 5) {
    // JOGO: Glowing sub-surface volcanic fissures
    // Emissive incandescent core + charred skin border
    float fissurePulse = 1.0 + 0.25 * sin(uTime * 5.0 + vUv.x * 10.0);
    vec3 magmaGlow = detail.rgb * fissurePulse * 1.5;
    finalColor = mix(webcamColor.rgb, magmaGlow + webcamColor.rgb * 0.2, detailAlpha);

  } else if (uDomainId == 3) {
    // MEGUMI: Liquid-ink shadow tendrils
    vec3 shadowInk = detail.rgb * (0.2 + 0.8 * lum);
    finalColor = mix(webcamColor.rgb, shadowInk * 0.5, detailAlpha);

  } else if (uDomainId == 4) {
    // HAKARI: Emerald jackpot runes & electric temple arcs
    float spark = 1.0 + 0.3 * sin(uTime * 12.0 + vUv.y * 20.0);
    vec3 jackpotGlow = detail.rgb * spark;
    finalColor = mix(webcamColor.rgb, jackpotGlow, detailAlpha) + detail.rgb * detailAlpha * 0.4;

  } else if (uDomainId == 8) {
    // YUTA: Bruised under-eye shadows & violet cursed energy
    vec3 yutaShadow = mix(webcamColor.rgb * 0.45, detail.rgb, 0.4);
    finalColor = mix(webcamColor.rgb, yutaShadow, detailAlpha);

  } else {
    // Default skin-integrated multiply blend
    vec3 blended = mix(webcamColor.rgb, detail.rgb * (0.35 + 0.65 * lum), detailAlpha);
    finalColor = blended;
  }

  fragColor = vec4(finalColor, detailAlpha);
}
`;

// Eye / Iris Shader
const EYE_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPosition;
layout(location = 1) in vec2 aUv;

out vec2 vUv;

void main() {
  vUv = aUv;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const EYE_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uIrisCenter;   // Screen normalized center [0..1]
uniform float uIrisRadius;  // Screen normalized radius
uniform vec2 uScreenSize;
uniform vec2 uEyelid[6];    // 6-point eyelid loop in iris-local coords
uniform int uDomainId;
uniform float uBlink;       // 0.0 = open, 1.0 = closed
uniform float uTransformProgress;
uniform float uTime;
uniform vec3 uAccentColor;
uniform bool uIsLeftEye;

out vec4 fragColor;

void main() {
  if (uBlink > 0.85 || uTransformProgress < 0.01) {
    discard;
  }

  // Convert UV to iris-local coordinates [-1..1] where dist=1.0 is the iris edge
  vec2 localCoord = vUv * 2.0 - 1.0;
  float dist = length(localCoord);

  if (dist > 1.0) {
    discard;
  }

  // Strict Eyelid Landmark Polygon Clipping (6-point loop):
  // Winding-independent signed distance inside the 6-gon so iris vanishes on blink
  vec2 e0 = uEyelid[1] - uEyelid[0];
  vec2 e1 = uEyelid[2] - uEyelid[1];
  float winding = (e0.x * e1.y - e0.y * e1.x) >= 0.0 ? 1.0 : -1.0;

  float eyelidMask = 1.0;
  for (int i = 0; i < 6; i++) {
    int next = (i + 1) % 6;
    vec2 edge = uEyelid[next] - uEyelid[i];
    vec2 toPt = localCoord - uEyelid[i];
    float edgeLen = max(length(edge), 0.0001);
    float signedDist = winding * (edge.x * toPt.y - edge.y * toPt.x) / edgeLen;
    eyelidMask = min(eyelidMask, smoothstep(-0.04, 0.04, signedDist));
  }

  if (eyelidMask < 0.01) {
    discard;
  }

  // Radial crystalline iris fibers & radial domain gradient
  float angle = atan(localCoord.y, localCoord.x);
  float fibers = sin(angle * 28.0 + sin(angle * 9.0) * 2.5) * 0.14 + 0.86;
  float radialGrad = mix(1.25, 0.65, smoothstep(0.28, 0.88, dist));

  // Dark pupil in center (dist < 0.28)
  float pupil = smoothstep(0.25, 0.31, dist);

  // Dark limbal ring at outer iris border (0.82 .. 1.0)
  float limbalDark = smoothstep(0.82, 0.96, dist);
  float outerAlpha = 1.0 - smoothstep(0.94, 1.0, dist);

  vec3 irisColor = uAccentColor;

  if (uDomainId == 1) {
    // GOJO: Crystalline luminous Six Eyes (brilliant cyan/frost)
    float crystalline = sin(angle * 48.0) * sin(dist * 36.0 - uTime * 2.0) * 0.3 + 0.7;
    irisColor = mix(vec3(0.05, 0.6, 1.0), vec3(0.68, 0.96, 1.0), crystalline);
    irisColor *= (1.35 + 0.3 * sin(uTime * 3.0));

  } else if (uDomainId == 2) {
    // SUKUNA: Crimson irises with dark slit pupil
    irisColor = vec3(0.95, 0.08, 0.12) * fibers;
    pupil = smoothstep(0.12, 0.22, abs(localCoord.x) * 2.2 + abs(localCoord.y) * 0.6);

  } else if (uDomainId == 6) {
    // MAHITO: Heterochromatic iris shift
    if (uIsLeftEye) {
      irisColor = vec3(0.65, 0.72, 0.82) * fibers;
    } else {
      irisColor = mix(vec3(0.95, 0.68, 0.15), vec3(0.15, 0.85, 0.95), dist) * fibers;
    }

  } else if (uDomainId == 4) {
    // HAKARI: Emerald jackpot irises
    irisColor = vec3(0.1, 0.92, 0.45) * fibers;

  } else if (uDomainId == 8) {
    // YUTA: Violet cursed iris brilliance
    irisColor = vec3(0.72, 0.25, 0.98) * fibers * (1.1 + 0.2 * sin(uTime * 4.0));

  } else {
    irisColor = uAccentColor * fibers;
  }

  // Apply radial gradient, dark pupil, and dark limbal ring
  vec3 finalIris = irisColor * radialGrad;
  finalIris = mix(finalIris, vec3(0.02, 0.03, 0.05), limbalDark * 0.88);
  finalIris = mix(vec3(0.02, 0.02, 0.03), finalIris, pupil);

  // Crisp white catchlight dot
  vec2 catchlightPos = vec2(0.24, -0.28);
  float catchlight = 1.0 - smoothstep(0.03, 0.10, length(localCoord - catchlightPos));
  finalIris += vec3(1.0) * catchlight * 1.8;

  // Blink blendshape fade + strict eyelid polygon clip
  float blinkAlpha = (1.0 - smoothstep(0.45, 0.85, uBlink)) * uTransformProgress * eyelidMask * outerAlpha;

  fragColor = vec4(finalIris, blinkAlpha * 0.95);
}
`;

export class WebGLFaceVfxRenderer {
  private gl: WebGL2RenderingContext;
  private faceProgram: WebGLProgram | null = null;
  private eyeProgram: WebGLProgram | null = null;

  // Face Mesh Buffers
  private faceVao: WebGLVertexArrayObject | null = null;
  private facePosBuffer: WebGLBuffer | null = null;
  private faceUvBuffer: WebGLBuffer | null = null;
  private faceIndexBuffer: WebGLBuffer | null = null;
  private indexCount = 0;

  // Eye Buffers
  private eyeVao: WebGLVertexArrayObject | null = null;
  private eyeQuadBuffer: WebGLBuffer | null = null;

  // Pre-allocated dynamic vertex data (468 vertices * 3 coords)
  private vertexPositions: Float32Array = new Float32Array(468 * 3);
  private canonicalUvs: Float32Array = new Float32Array(468 * 2);
  private hasCalibratedUvs = false;

  // 1024x1024 Procedural Detail Textures Cache (DomainId -> WebGLTexture)
  private detailTextures: Map<string, WebGLTexture> = new Map();

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.initShaders();
    this.initFaceMeshGeometry();
    this.initEyeGeometry();
    this.preGenerateDetailTextures();
  }

  private initShaders(): void {
    this.faceProgram = this.createProgram(FACE_MESH_VS, FACE_MESH_FS);
    this.eyeProgram = this.createProgram(EYE_VS, EYE_FS);
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, vsSource);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      throw new Error(`Face VFX VS compile error: ${gl.getShaderInfoLog(vs)}`);
    }

    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fs, fsSource);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      throw new Error(`Face VFX FS compile error: ${gl.getShaderInfoLog(fs)}`);
    }

    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Face VFX Program link error: ${gl.getProgramInfoLog(program)}`);
    }

    return program;
  }

  private initFaceMeshGeometry(): void {
    const gl = this.gl;
    const tess = FaceLandmarker.FACE_LANDMARKS_TESSELATION;

    // Build canonical triangulation index buffer
    const indices = new Uint16Array(tess.length);
    for (let i = 0; i < tess.length; i++) {
      indices[i] = tess[i].start;
    }
    this.indexCount = indices.length;

    this.faceVao = gl.createVertexArray();
    gl.bindVertexArray(this.faceVao);

    // Dynamic position buffer
    this.facePosBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.facePosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.vertexPositions.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    // Static canonical UV buffer
    this.faceUvBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.faceUvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.canonicalUvs.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

    // Element array buffer
    this.faceIndexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.faceIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
  }

  private initEyeGeometry(): void {
    const gl = this.gl;
    this.eyeVao = gl.createVertexArray();
    gl.bindVertexArray(this.eyeVao);

    // Full quad for eye rendering
    const quadVertices = new Float32Array([
      // pos: x, y, uv: u, v
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
      -1,  1, 0, 0,
       1, -1, 1, 1,
       1,  1, 1, 0,
    ]);

    this.eyeQuadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.eyeQuadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, quadVertices, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 4 * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 4 * 4, 2 * 4);

    gl.bindVertexArray(null);
  }

  /**
   * Pre-generates crisp 1024x1024 procedural UV detail textures once at startup.
   * Zero per-frame allocations.
   */
  private preGenerateDetailTextures(): void {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const domains: DomainId[] = [
      'MALEVOLENT_SHRINE',
      'WOMB_PROFUSION',
      'SELF_EMBODIMENT_PERFECTION',
      'COFFIN_IRON_MOUNTAIN',
      'CHIMERA_SHADOW',
      'IDLE_DEATH_GAMBLE',
      'AUTHENTIC_MUTUAL_LOVE',
      'UNLIMITED_VOID',
    ];

    for (const d of domains) {
      ctx.clearRect(0, 0, size, size);
      this.drawProceduralTexture(ctx, size, d);

      const tex = this.gl.createTexture()!;
      this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
      this.gl.texImage2D(
        this.gl.TEXTURE_2D,
        0,
        this.gl.RGBA8,
        this.gl.RGBA,
        this.gl.UNSIGNED_BYTE,
        canvas
      );
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, this.gl.LINEAR);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, this.gl.LINEAR);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
      this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);
      this.detailTextures.set(d, tex);
    }
  }

  private drawProceduralTexture(ctx: CanvasRenderingContext2D, size: number, domain: DomainId): void {
    const cx = size * 0.5;

    switch (domain) {
      case 'MALEVOLENT_SHRINE': {
        // SUKUNA: Forehead Crest, Cheek Bands, Nose Stripe, Secondary Crimson Eyes
        ctx.fillStyle = '#08080a';
        ctx.strokeStyle = '#08080a';
        ctx.lineWidth = 14;

        // 1. Forehead Diamond & Rings (u=0.5, v=0.22)
        const fy = size * 0.22;
        ctx.beginPath();
        ctx.arc(cx, fy, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, fy, 75, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillRect(cx - 110, fy - 7, 220, 14);

        // 2. Nose bridge cross-stripe (v=0.45)
        const ny = size * 0.45;
        ctx.fillRect(cx - 75, ny - 10, 150, 20);

        // 3. Cheek curved ink bands (u=0.26 & 0.74, v=0.52..0.68)
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.arc(size * 0.24, size * 0.58, 80, -Math.PI * 0.2, Math.PI * 0.35);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(size * 0.76, size * 0.58, 80, Math.PI * 0.65, Math.PI * 1.2);
        ctx.stroke();

        // 4. Secondary Narrowed Crimson Eyes beneath lower eyelids (u=0.32 & 0.68, v=0.45)
        const ey = size * 0.45;
        for (const ex of [size * 0.32, size * 0.68]) {
          // Eye outline
          ctx.strokeStyle = '#3b0707';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.ellipse(ex, ey, 38, 12, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Sclera dark-red
          ctx.fillStyle = '#6b0d0d';
          ctx.beginPath();
          ctx.ellipse(ex, ey, 36, 10, 0, 0, Math.PI * 2);
          ctx.fill();

          // Glowing crimson iris
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(ex, ey, 9, 0, Math.PI * 2);
          ctx.fill();

          // Slit pupil
          ctx.fillStyle = '#000000';
          ctx.fillRect(ex - 2, ey - 9, 4, 18);
        }
        break;
      }

      case 'WOMB_PROFUSION': {
        // KENJAKU: Realistic Beveled Forehead Suture Scar
        const sy = size * 0.23;
        const leftX = size * 0.22;
        const rightX = size * 0.78;

        // Dark incision crease shadow
        ctx.strokeStyle = '#261214';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(leftX, sy);
        ctx.quadraticCurveTo(cx, sy + 32, rightX, sy);
        ctx.stroke();

        // Raised flesh bevel highlight
        ctx.strokeStyle = '#9c5258';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(leftX, sy - 5);
        ctx.quadraticCurveTo(cx, sy + 27, rightX, sy - 5);
        ctx.stroke();

        // Black surgical thread stitches + knots every 28px
        ctx.strokeStyle = '#050507';
        ctx.fillStyle = '#050507';
        ctx.lineWidth = 6;
        for (let x = leftX + 24; x < rightX - 20; x += 28) {
          const t = (x - leftX) / (rightX - leftX);
          const y = sy + Math.sin(t * Math.PI) * 32;
          ctx.beginPath();
          ctx.moveTo(x - 6, y - 18);
          ctx.lineTo(x + 6, y + 18);
          ctx.stroke();

          // Suture knot dot
          ctx.beginPath();
          ctx.arc(x + 7, y + 19, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'SELF_EMBODIMENT_PERFECTION': {
        // MAHITO: 3D Patchwork Sutures with Skin Dimpling Shadow
        // Diagonal stitch crossing from cheek over nose bridge
        ctx.strokeStyle = '#1e1b24';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(size * 0.26, size * 0.54);
        ctx.lineTo(cx, size * 0.48);
        ctx.lineTo(size * 0.74, size * 0.56);
        ctx.stroke();

        // Suture cross-stitches with skin dimpling drop shadow
        ctx.lineWidth = 5;
        for (let t = 0.05; t < 0.95; t += 0.08) {
          const px = size * 0.26 + (size * 0.48) * t;
          const py = size * 0.54 + (t < 0.5 ? -0.06 : 0.08) * size * (t < 0.5 ? t * 2 : (t - 0.5) * 2);
          // Drop shadow
          ctx.strokeStyle = 'rgba(15, 10, 20, 0.65)';
          ctx.beginPath();
          ctx.moveTo(px - 14, py - 10 + 4);
          ctx.lineTo(px + 14, py + 10 + 4);
          ctx.stroke();

          // Suture thread
          ctx.strokeStyle = '#0f0e14';
          ctx.beginPath();
          ctx.moveTo(px - 14, py - 10);
          ctx.lineTo(px + 14, py + 10);
          ctx.stroke();
        }
        break;
      }

      case 'COFFIN_IRON_MOUNTAIN': {
        // JOGO: Branching Sub-Surface Magma Fissures
        ctx.lineCap = 'round';
        const drawFissure = (x1: number, y1: number, x2: number, y2: number) => {
          // Charred crust border
          ctx.strokeStyle = '#2b0c04';
          ctx.lineWidth = 18;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Glowing molten magma core
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          // Hot incandescent highlight
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        };

        drawFissure(size * 0.2, size * 0.35, size * 0.38, size * 0.3);
        drawFissure(size * 0.38, size * 0.3, size * 0.46, size * 0.24);
        drawFissure(size * 0.8, size * 0.35, size * 0.62, size * 0.3);
        drawFissure(size * 0.62, size * 0.3, size * 0.54, size * 0.24);
        drawFissure(size * 0.25, size * 0.6, size * 0.35, size * 0.52);
        drawFissure(size * 0.75, size * 0.6, size * 0.65, size * 0.52);
        break;
      }

      case 'CHIMERA_SHADOW': {
        // MEGUMI: Liquid-Ink Shadow Tendrils rising along jawline
        ctx.fillStyle = '#06060c';
        for (let i = 0; i < 9; i++) {
          const tx = size * (0.28 + i * 0.055);
          const ty = size * 0.92;
          const h = 80 + Math.sin(i * 1.8) * 55;
          ctx.beginPath();
          ctx.moveTo(tx - 18, ty);
          ctx.quadraticCurveTo(tx - 10, ty - h * 0.6, tx, ty - h);
          ctx.quadraticCurveTo(tx + 10, ty - h * 0.6, tx + 18, ty);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }

      case 'IDLE_DEATH_GAMBLE': {
        // HAKARI: Emerald Jackpot Runes & Electric Temple Arcs
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 6;
        for (const tx of [size * 0.2, size * 0.8]) {
          ctx.strokeRect(tx - 25, size * 0.32, 50, 60);
          ctx.beginPath();
          ctx.moveTo(tx - 15, size * 0.35);
          ctx.lineTo(tx + 15, size * 0.35);
          ctx.lineTo(tx - 8, size * 0.42);
          ctx.lineTo(tx + 12, size * 0.42);
          ctx.stroke();
        }
        break;
      }

      case 'AUTHENTIC_MUTUAL_LOVE': {
        // YUTA: Dark Under-Eye Shadows with Violet Cursed Veins
        ctx.fillStyle = 'rgba(45, 12, 60, 0.75)';
        ctx.beginPath();
        ctx.ellipse(size * 0.32, size * 0.46, 60, 22, 0, 0, Math.PI * 2);
        ctx.ellipse(size * 0.68, size * 0.46, 60, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      default:
        break;
    }
  }

  /**
   * Updates face vertex buffer with detected 3D landmarks.
   */
  public updateLandmarks(faceData: FaceData): void {
    const landmarks = faceData.landmarks;
    if (!landmarks || landmarks.length < 468) return;

    // Calibrate canonical UVs on first detection
    if (!this.hasCalibratedUvs) {
      const p10 = landmarks[10];   // Top forehead
      const p152 = landmarks[152]; // Chin
      const p234 = landmarks[234]; // Right cheek
      const p454 = landmarks[454]; // Left cheek
      const p168 = landmarks[168]; // Glabella center

      const faceW = Math.max(0.1, Math.hypot(p454.x - p234.x, p454.y - p234.y));
      const faceH = Math.max(0.1, Math.hypot(p152.x - p10.x, p152.y - p10.y));

      for (let i = 0; i < 468; i++) {
        const pt = landmarks[i];
        const u = 0.5 + ((pt.x - p168.x) / faceW) * 0.75;
        const v = 0.45 + ((pt.y - p168.y) / faceH) * 0.85;
        this.canonicalUvs[i * 2] = Math.max(0.0, Math.min(1.0, u));
        this.canonicalUvs[i * 2 + 1] = Math.max(0.0, Math.min(1.0, v));
      }

      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.faceUvBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.canonicalUvs);
      this.hasCalibratedUvs = true;
    }

    // Populate dynamic positions (468 vertices)
    for (let i = 0; i < 468; i++) {
      const lm = landmarks[i];
      this.vertexPositions[i * 3] = lm.x;
      this.vertexPositions[i * 3 + 1] = lm.y;
      this.vertexPositions[i * 3 + 2] = lm.z;
    }

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.facePosBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vertexPositions);
  }

  /**
   * Renders the 3D Face Mesh and photorealistic Iris Eye VFX.
   */
  public render(
    viewportWidth: number,
    viewportHeight: number,
    webcamTex: WebGLTexture,
    hairMaskTex: WebGLTexture,
    activeDomain: DomainId,
    transformProgress: number,
    time: number,
    faceData: FaceData | null,
    coverScale: [number, number] = [1, 1],
    coverOffset: [number, number] = [0, 0],
    hasMask = true
  ): void {
    if (!faceData || !faceData.landmarks || faceData.landmarks.length < 468 || transformProgress <= 0.01) {
      return;
    }

    const gl = this.gl;
    const meta = DOMAIN_METADATA[activeDomain];
    const accentHex = meta ? meta.accentColor : '#38bdf8';
    const accentRgb = this.hexToRgb(accentHex);

    // 1. RENDER 3D FACE MESH MARKINGS
    const detailTex = this.detailTextures.get(activeDomain);
    if (detailTex && this.faceProgram && this.faceVao) {
      gl.useProgram(this.faceProgram);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);

      // Bind Textures
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, webcamTex);
      gl.uniform1i(gl.getUniformLocation(this.faceProgram, 'uWebcam'), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, hairMaskTex);
      gl.uniform1i(gl.getUniformLocation(this.faceProgram, 'uHairMask'), 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, detailTex);
      gl.uniform1i(gl.getUniformLocation(this.faceProgram, 'uDetailTex'), 2);

      gl.uniform2f(gl.getUniformLocation(this.faceProgram, 'uViewport'), viewportWidth, viewportHeight);
      gl.uniform1i(gl.getUniformLocation(this.faceProgram, 'uDomainId'), this.getDomainNumericId(activeDomain));
      gl.uniform1f(gl.getUniformLocation(this.faceProgram, 'uTransformProgress'), transformProgress);
      gl.uniform1f(gl.getUniformLocation(this.faceProgram, 'uTime'), time);
      gl.uniform3f(gl.getUniformLocation(this.faceProgram, 'uAccentColor'), accentRgb[0], accentRgb[1], accentRgb[2]);
      gl.uniform2f(gl.getUniformLocation(this.faceProgram, 'uCoverScale'), coverScale[0], coverScale[1]);
      gl.uniform2f(gl.getUniformLocation(this.faceProgram, 'uCoverOffset'), coverOffset[0], coverOffset[1]);
      gl.uniform1i(gl.getUniformLocation(this.faceProgram, 'uHasMask'), hasMask ? 1 : 0);

      gl.bindVertexArray(this.faceVao);
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
    }

    // 2. RENDER PHOTOREALISTIC EYE / IRIS SHADER
    this.renderIrises(viewportWidth, viewportHeight, activeDomain, transformProgress, time, faceData, accentRgb);
  }

  private renderIrises(
    vw: number,
    vh: number,
    activeDomain: DomainId,
    transformProgress: number,
    time: number,
    faceData: FaceData,
    accentRgb: [number, number, number]
  ): void {
    if (!this.eyeProgram || !this.eyeVao) return;
    const landmarks = faceData.landmarks;
    if (landmarks.length < 478) return;

    const gl = this.gl;
    gl.useProgram(this.eyeProgram);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.bindVertexArray(this.eyeVao);

    // Left Eye Iris: center = landmark 473, edge = landmark 474, eyelid = [362, 385, 387, 263, 373, 380]
    // Right Eye Iris: center = landmark 468, edge = landmark 469, eyelid = [33, 160, 158, 133, 153, 144]
    const leftCenter = landmarks[473] || landmarks[468];
    const leftEdge = landmarks[474] || landmarks[469];
    const rightCenter = landmarks[468] || landmarks[473];
    const rightEdge = landmarks[469] || landmarks[474];

    const leftRadiusPx = Math.max(4, Math.hypot((leftCenter.x - leftEdge.x) * vw, (leftCenter.y - leftEdge.y) * vh));
    const rightRadiusPx = Math.max(4, Math.hypot((rightCenter.x - rightEdge.x) * vw, (rightCenter.y - rightEdge.y) * vh));

    const blinkLeft = faceData.blendshapes['eyeBlinkLeft'] || 0;
    const blinkRight = faceData.blendshapes['eyeBlinkRight'] || 0;

    const leftLoopIndices = [362, 385, 387, 263, 373, 380];
    const rightLoopIndices = [33, 160, 158, 133, 153, 144];

    const eyeList = [
      { center: leftCenter, radiusPx: leftRadiusPx, blink: blinkLeft, isLeft: true, loop: leftLoopIndices },
      { center: rightCenter, radiusPx: rightRadiusPx, blink: blinkRight, isLeft: false, loop: rightLoopIndices },
    ];

    for (const eye of eyeList) {
      if (eye.blink > 0.85) continue;

      // Pixel-accurate viewport centered on iris (boxSize = 2 * radiusPx so localCoord [-1..1] = iris radius)
      const eyePx = eye.center.x * vw;
      const eyePy = (1.0 - eye.center.y) * vh;
      const halfBox = eye.radiusPx;
      const boxSize = halfBox * 2.0;

      gl.viewport(
        Math.floor(eyePx - halfBox),
        Math.floor(eyePy - halfBox),
        Math.ceil(boxSize),
        Math.ceil(boxSize)
      );

      // Convert 6 eyelid loop landmarks into iris-local [-1..1] coordinates
      const eyelidLocal = new Float32Array(12);
      for (let i = 0; i < 6; i++) {
        const pt = landmarks[eye.loop[i]];
        eyelidLocal[i * 2] = ((pt.x - eye.center.x) * vw) / halfBox;
        eyelidLocal[i * 2 + 1] = ((pt.y - eye.center.y) * vh) / halfBox;
      }

      gl.uniform2f(gl.getUniformLocation(this.eyeProgram, 'uIrisCenter'), eye.center.x, eye.center.y);
      gl.uniform1f(gl.getUniformLocation(this.eyeProgram, 'uIrisRadius'), eye.radiusPx / Math.max(vw, vh));
      gl.uniform2f(gl.getUniformLocation(this.eyeProgram, 'uScreenSize'), vw, vh);
      gl.uniform2fv(gl.getUniformLocation(this.eyeProgram, 'uEyelid'), eyelidLocal);
      gl.uniform1i(gl.getUniformLocation(this.eyeProgram, 'uDomainId'), this.getDomainNumericId(activeDomain));
      gl.uniform1f(gl.getUniformLocation(this.eyeProgram, 'uBlink'), eye.blink);
      gl.uniform1f(gl.getUniformLocation(this.eyeProgram, 'uTransformProgress'), transformProgress);
      gl.uniform1f(gl.getUniformLocation(this.eyeProgram, 'uTime'), time);
      gl.uniform3f(gl.getUniformLocation(this.eyeProgram, 'uAccentColor'), accentRgb[0], accentRgb[1], accentRgb[2]);
      gl.uniform1i(gl.getUniformLocation(this.eyeProgram, 'uIsLeftEye'), eye.isLeft ? 1 : 0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // Restore full viewport
    gl.viewport(0, 0, vw, vh);
    gl.bindVertexArray(null);
  }

  private getDomainNumericId(domain: DomainId): number {
    switch (domain) {
      case 'UNLIMITED_VOID': return 1;
      case 'MALEVOLENT_SHRINE': return 2;
      case 'CHIMERA_SHADOW': return 3;
      case 'IDLE_DEATH_GAMBLE': return 4;
      case 'COFFIN_IRON_MOUNTAIN': return 5;
      case 'SELF_EMBODIMENT_PERFECTION': return 6;
      case 'WOMB_PROFUSION': return 7;
      case 'AUTHENTIC_MUTUAL_LOVE': return 8;
      case 'DEADLY_SENTENCING': return 9;
      case 'HORIZON_CAPTIVATING_SKANDHA': return 10;
      case 'TIME_CELL_MOON_PALACE': return 11;
      case 'THREEFOLD_AFFLICTION': return 12;
      case 'SOUL_SANCTUARY': return 13;
      default: return 0;
    }
  }

  private hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [
      ((num >> 16) & 255) / 255,
      ((num >> 8) & 255) / 255,
      (num & 255) / 255,
    ];
  }

  public destroy(): void {
    const gl = this.gl;
    if (this.faceVao) gl.deleteVertexArray(this.faceVao);
    if (this.facePosBuffer) gl.deleteBuffer(this.facePosBuffer);
    if (this.faceUvBuffer) gl.deleteBuffer(this.faceUvBuffer);
    if (this.faceIndexBuffer) gl.deleteBuffer(this.faceIndexBuffer);
    if (this.eyeVao) gl.deleteVertexArray(this.eyeVao);
    if (this.eyeQuadBuffer) gl.deleteBuffer(this.eyeQuadBuffer);
    if (this.faceProgram) gl.deleteProgram(this.faceProgram);
    if (this.eyeProgram) gl.deleteProgram(this.eyeProgram);

    this.detailTextures.forEach((tex) => gl.deleteTexture(tex));
    this.detailTextures.clear();
  }
}
