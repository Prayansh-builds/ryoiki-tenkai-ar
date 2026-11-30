import { DOMAIN_METADATA, DomainId } from '../types/domain';

// Screen Quad Vertex Shader
const QUAD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPosition;
layout(location = 1) in vec2 aUv;

out vec2 vUv;

void main() {
  vUv = aUv;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// Master Composite Fragment Shader (Edge-Guided Matting, Light Wrap, Hair Recolor, Parallax, Relighting)
const COMPOSITE_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uWebcam;
uniform sampler2D uMask;
uniform sampler2D uHairMask;
uniform sampler2D uDomainBg;
uniform sampler2D uBlurredBg;
uniform sampler2D uFaceVfx;
uniform sampler2D uOverlays;

uniform vec2 uResolution;
uniform vec2 uHeadOffset;      // (headX, headY) for 3D depth parallax
uniform vec2 uCoverScale;      // object-fit: cover scale (scaleX, scaleY)
uniform vec2 uCoverOffset;     // object-fit: cover offset (offsetX, offsetY)
uniform int uDomainId;
uniform vec3 uAccentColor;
uniform float uTransformProgress;
uniform float uTime;
uniform bool uIsDomainActive;
uniform bool uSimulationMode;
uniform bool uCinematicFxUltra;
uniform bool uHasMask;

out vec4 fragColor;

void main() {
  vec2 uv = vUv;
  vec2 texel = 1.0 / uResolution;

  // Compute mirrored (facingMode: user) + object-fit: cover webcam UV
  vec2 mirroredScreenUv = vec2(1.0 - uv.x, uv.y);
  vec2 webcamUv = clamp((mirroredScreenUv - uCoverOffset) / max(uCoverScale, vec2(0.001)), 0.0, 1.0);
  // MediaPipe masks are not Y-flipped on upload
  vec2 maskUv = vec2(webcamUv.x, 1.0 - webcamUv.y);

  // 1. 3D Camera Parallax on Domain Background
  // Foreground moves less, deep background shifts with head movement
  vec2 bgUv = uv + uHeadOffset * 0.035;
  bgUv = clamp(bgUv, 0.0, 1.0);

  vec4 domainBg = texture(uDomainBg, bgUv);
  vec4 webcamColor = texture(uWebcam, webcamUv);

  if (!uIsDomainActive) {
    // Standby mode: mirrored & cover-cropped webcam or simulation
    vec4 baseColor = uSimulationMode ? vec4(0.02, 0.02, 0.03, 1.0) : webcamColor;
    vec4 faceVfx = texture(uFaceVfx, uv);
    vec3 withFace = mix(baseColor.rgb, faceVfx.rgb, faceVfx.a);
    vec4 overlay = texture(uOverlays, uv);
    fragColor = vec4(mix(withFace, overlay.rgb, overlay.a), 1.0);
    return;
  }

  // 2. Edge-Guided Alpha Matting for Razor-Sharp Silhouette
  float mask = uHasMask ? texture(uMask, maskUv).r : 1.0;

  if (uHasMask && mask > 0.02 && mask < 0.98) {
    vec3 cR = texture(uWebcam, clamp(webcamUv + vec2(texel.x, 0.0), 0.0, 1.0)).rgb;
    vec3 cL = texture(uWebcam, clamp(webcamUv - vec2(texel.x, 0.0), 0.0, 1.0)).rgb;
    vec3 cT = texture(uWebcam, clamp(webcamUv + vec2(0.0, texel.y), 0.0, 1.0)).rgb;
    vec3 cB = texture(uWebcam, clamp(webcamUv - vec2(0.0, texel.y), 0.0, 1.0)).rgb;

    float grad = length(cR - cL) + length(cT - cB);
    mask = smoothstep(0.35 - grad * 0.28, 0.65 + grad * 0.28, mask);
  }

  // 3. Multiclass Hair Transformation (Preserving Luminance & Strand Highlights)
  float hair = uHasMask ? texture(uHairMask, maskUv).r * mask : 0.0;
  float lum = dot(webcamColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 styledHair = webcamColor.rgb;

  if (hair > 0.04 && uTransformProgress > 0.01) {
    if (uDomainId == 1) {
      // GOJO: Frost-silver hair preserving strand shadow depth
      vec3 silver = vec3(pow(lum, 0.72) * 1.15 + 0.12) + vec3(0.02, 0.05, 0.09);
      styledHair = silver;
    } else if (uDomainId == 2) {
      // SUKUNA: Deep dark-crimson hair contrast
      styledHair = webcamColor.rgb * vec3(1.35, 0.62, 0.70);
    } else if (uDomainId == 6) {
      // MAHITO: Muted blue-grey hair tint
      styledHair = mix(vec3(lum), vec3(0.42, 0.50, 0.62) * lum * 1.8, 0.65);
    } else if (uDomainId == 3) {
      // MEGUMI: Deep obsidian hair with indigo sheen
      styledHair = webcamColor.rgb * 0.38 + vec3(0.04, 0.05, 0.14) * lum;
    } else if (uDomainId == 5) {
      // JOGO: Charred ash with faint ember highlights
      styledHair = mix(vec3(lum * 0.4), vec3(0.38, 0.16, 0.08) * lum * 2.0, 0.45);
    } else if (uDomainId == 4) {
      // HAKARI: Bleached golden blonde
      styledHair = vec3(lum * 1.25, lum * 1.16, lum * 0.62) + 0.08;
    } else if (uDomainId == 8) {
      // YUTA: Jet black with subtle violet cursed sheen
      styledHair = webcamColor.rgb * 0.42 + vec3(0.09, 0.02, 0.14) * lum;
    } else {
      // Generic subtle Domain hair sheen
      styledHair = mix(webcamColor.rgb, webcamColor.rgb * uAccentColor * 1.35, 0.4);
    }
  }

  vec3 userRgb = mix(webcamColor.rgb, styledHair, hair * uTransformProgress * 0.92);

  // 4. Volumetric Light Wrap & Environmental Relighting
  if (uCinematicFxUltra) {
    // Sample downsampled blurred background
    vec3 blurredBg = texture(uBlurredBg, uv).rgb;

    // Light Wrap at hair & shoulder silhouette edges
    float edgeBand = smoothstep(0.2, 0.75, mask) * (1.0 - smoothstep(0.85, 1.0, mask));
    userRgb = mix(userRgb, userRgb + blurredBg * 0.9, edgeBand * 0.65);

    // Directional rim lighting keyed to Domain accent color
    float maskR = texture(uMask, uv + vec2(texel.x * 2.0, 0.0)).r;
    float maskL = texture(uMask, uv - vec2(texel.x * 2.0, 0.0)).r;
    float maskT = texture(uMask, uv + vec2(0.0, texel.y * 2.0)).r;
    float maskB = texture(uMask, uv - vec2(0.0, texel.y * 2.0)).r;

    vec2 rimNormal = vec2(maskR - maskL, maskT - maskB);
    float rim = length(rimNormal) * smoothstep(0.1, 0.8, mask) * 2.2;
    userRgb += uAccentColor * rim * 0.45;

    // Cinematic body shadow contrast
    userRgb = mix(userRgb * 0.88, userRgb, pow(lum, 0.85));
  }

  // 5. Composite User Foreground over Domain Background
  vec3 composite = uHasMask
    ? mix(domainBg.rgb, userRgb, mask)
    : mix(userRgb, domainBg.rgb, 0.38 * uTransformProgress);

  // 6. Blend 3D Face VFX & Markings
  vec4 faceVfx = texture(uFaceVfx, uv);
  composite = mix(composite, faceVfx.rgb, faceVfx.a * (uHasMask ? mask : 1.0));

  // 7. Blend 2D Overlays (particles, lightning, charge rings, HUD)
  vec4 overlay = texture(uOverlays, uv);
  composite = mix(composite, overlay.rgb, overlay.a);

  // 8. Atmospheric Foreground Haze passing lightly in front of user
  float haze = sin(uv.x * 6.0 + uTime * 0.8) * cos(uv.y * 4.0 - uTime * 0.5) * 0.035;
  composite += uAccentColor * max(0.0, haze);

  fragColor = vec4(composite, 1.0);
}
`;

// Post-Processing Fragment Shader (MAPPA Impact Frame, Dual-Kawase Bloom, Chromatic Aberration, Heat Shimmer, 35mm Grain)
const POST_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uResolution;
uniform int uDomainId;
uniform float uTime;
uniform float uAberrationStrength;
uniform float uHeatShimmer;
uniform float uImpactTime; // > 0 triggers MAPPA impact frames (total 110ms)
uniform float uActivationShock; // 1.0 -> 0.0 decaying shockwave & radial speed lines
uniform bool uCinematicFxUltra;

out vec4 fragColor;

vec3 applyDomainColorGrading(vec3 col, int domainId) {
  // High-contrast anime S-curve base
  vec3 graded = smoothstep(0.02, 0.98, col);
  float lum = dot(graded, vec3(0.299, 0.587, 0.114));

  if (domainId == 1) {
    // Unlimited Void: deep cosmic cyan/indigo contrast
    graded = mix(graded * vec3(0.85, 0.95, 1.18), graded * 1.15, smoothstep(0.4, 0.9, lum));
  } else if (domainId == 2) {
    // Malevolent Shrine: stark crimson & obsidian ink
    graded = mix(graded * vec3(1.12, 0.72, 0.72), graded * vec3(1.25, 0.85, 0.85), lum);
  } else if (domainId == 3) {
    // Chimera Shadow Garden: deep abyssal violet shadows + gold highlights
    graded = mix(graded * vec3(0.75, 0.72, 1.1), graded * vec3(1.1, 1.05, 1.2), lum);
  } else if (domainId == 4) {
    // Idle Death Gamble: neon magenta & gold vibrancy
    graded = pow(graded, vec3(0.92)) * vec3(1.12, 1.02, 1.15);
  } else if (domainId == 5) {
    // Coffin of the Iron Mountain: scorching magma amber contrast
    graded = graded * vec3(1.22, 0.92, 0.75);
  } else if (domainId == 6) {
    // Self-Embodiment of Perfection: eerie pale-violet contrast
    graded = graded * vec3(1.06, 0.88, 1.18);
  } else if (domainId == 7) {
    // Womb Profusion: dark plum/indigo horror grading
    graded = graded * vec3(0.92, 0.85, 1.15);
  } else if (domainId == 8) {
    // Authentic Mutual Love: twilight rose-crimson
    graded = graded * vec3(1.15, 0.92, 1.04);
  } else if (domainId == 9) {
    // Deadly Sentencing: noir monochrome-gold courtroom
    vec3 mono = vec3(lum);
    graded = mix(mono, graded * vec3(1.15, 1.02, 0.78), 0.55);
  } else if (domainId == 10) {
    // Captivating Skandha: saturated tropical sunset & cyan
    graded = pow(graded, vec3(0.95)) * vec3(1.08, 1.06, 1.12);
  } else if (domainId == 11) {
    // Time Cell Moon Palace: deep violet & crimson 24-FPS contrast
    graded = graded * vec3(1.08, 0.86, 1.18);
  } else if (domainId == 12) {
    // Threefold Affliction: stark silver-white & pitch-black
    graded = mix(graded, vec3(lum) * 1.12, 0.45);
  } else if (domainId == 13) {
    // Soul Sanctuary: warm golden-hour amber
    graded = graded * vec3(1.16, 1.02, 0.84);
  }
  return clamp(graded, 0.0, 1.0);
}

void main() {
  vec2 uv = vUv;

  // 0. Activation Shockwave Ring & Zoom Recoil
  vec2 centeredUv = uv - vec2(0.5);
  float radialDist = length(centeredUv);
  if (uActivationShock > 0.005) {
    float waveRadius = (1.0 - uActivationShock) * 0.85;
    float ring = exp(-pow((radialDist - waveRadius) * 14.0, 2.0)) * uActivationShock;
    uv -= normalize(centeredUv + vec2(0.0001)) * ring * 0.045;
    // Subtle radial zoom recoil
    uv = vec2(0.5) + (uv - vec2(0.5)) * (1.0 - uActivationShock * 0.035);
  }

  // 1. Heat-Shimmer Distortion for Shrine & Volcano
  if (uHeatShimmer > 0.01) {
    float wave = sin(uv.y * 42.0 + uTime * 8.0) * cos(uv.x * 28.0 + uTime * 5.0) * 0.004 * uHeatShimmer;
    uv.x += wave;
  }

  // 2. MAPPA High-Contrast Manga Impact Frames (110ms total)
  if (uImpactTime > 0.0 && uImpactTime <= 0.110) {
    vec3 sceneCol = texture(uScene, uv).rgb;
    float sceneLum = dot(sceneCol, vec3(0.299, 0.587, 0.114));

    vec2 centered = uv - vec2(0.5);
    float angle = atan(centered.y, centered.x);
    float speedline = step(0.5, fract(sin(angle * 32.0) * 43758.5453));

    if (uImpactTime <= 0.055) {
      // Impact Frame 1 (0..55ms): Inverted silhouette with black speedlines
      float ink = sceneLum > 0.45 ? 1.0 : 0.0;
      vec3 mappa1 = mix(vec3(0.0), vec3(1.0), ink * speedline);
      fragColor = vec4(mappa1, 1.0);
      return;
    } else {
      // Impact Frame 2 (55..110ms): Polarity reversal with explosive white speedlines
      float ink = sceneLum < 0.4 ? 0.0 : 1.0;
      vec3 mappa2 = mix(vec3(1.0), vec3(0.0), (1.0 - ink) * speedline);
      fragColor = vec4(mappa2, 1.0);
      return;
    }
  }

  // 3. Radial Chromatic Aberration
  vec2 dir = uv - vec2(0.5);
  float dist = length(dir);
  float abb = (uAberrationStrength + uActivationShock * 0.6) * dist * 0.025;

  float r = texture(uScene, uv - dir * abb).r;
  float g = texture(uScene, uv).g;
  float b = texture(uScene, uv + dir * abb).b;
  vec3 color = vec3(r, g, b);

  // 4. Dual-Kawase Bloom Additive Blend
  if (uCinematicFxUltra) {
    vec3 bloom = texture(uBloom, uv).rgb;
    color += bloom * 1.35;
  }

  // 5. High-Contrast Anime Color Grading per Domain
  if (uDomainId > 0) {
    color = applyDomainColorGrading(color, uDomainId);
  }

  // 6. Activation Radial Speed Lines
  if (uActivationShock > 0.02) {
    float angle = atan(dir.y, dir.x);
    float rays = pow(abs(sin(angle * 48.0 + uTime * 10.0)), 12.0);
    float edgeMask = smoothstep(0.18, 0.72, dist);
    color += vec3(1.0) * rays * edgeMask * uActivationShock * 0.55;
  }

  // 7. Subtle Animated 35mm Film Grain
  float noise = fract(sin(dot(uv * (uTime + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
  color += (noise - 0.5) * 0.032;

  fragColor = vec4(color, 1.0);
}
`;

// Simple Bright-Pass Filter Shader
const BRIGHT_PASS_FS = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uSource;
uniform float uThreshold;

out vec4 fragColor;

void main() {
  vec4 col = texture(uSource, vUv);
  float lum = dot(col.rgb, vec3(0.299, 0.587, 0.114));
  if (lum > uThreshold) {
    fragColor = vec4(col.rgb * (lum - uThreshold) * 1.8, 1.0);
  } else {
    fragColor = vec4(0.0);
  }
}
`;

// Blur Pass Shader
const BLUR_FS = `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uOffset;

out vec4 fragColor;

void main() {
  vec2 uv = vUv;
  vec4 sum = vec4(0.0);
  sum += texture(uSource, uv + vec2(-uOffset.x, -uOffset.y)) * 0.25;
  sum += texture(uSource, uv + vec2( uOffset.x, -uOffset.y)) * 0.25;
  sum += texture(uSource, uv + vec2(-uOffset.x,  uOffset.y)) * 0.25;
  sum += texture(uSource, uv + vec2( uOffset.x,  uOffset.y)) * 0.25;
  fragColor = sum;
}
`;

export interface WebGLCompositeConfig {
  ultraQuality: boolean;
}

export class WebGLCompositeRenderer {
  private gl: WebGL2RenderingContext;

  // Shaders
  private compositeProg: WebGLProgram | null = null;
  private postProg: WebGLProgram | null = null;
  private brightProg: WebGLProgram | null = null;
  private blurProg: WebGLProgram | null = null;

  // Quad Geometry
  private quadVao: WebGLVertexArrayObject | null = null;
  private quadBuffer: WebGLBuffer | null = null;

  // Pre-allocated WebGL Textures
  public webcamTex: WebGLTexture | null = null;
  public maskTex: WebGLTexture | null = null;
  public hairMaskTex: WebGLTexture | null = null;
  public domainBgTex: WebGLTexture | null = null;
  public overlayTex: WebGLTexture | null = null;
  public faceVfxTex: WebGLTexture | null = null;

  // Framebuffer Objects
  private sceneFbo: WebGLFramebuffer | null = null;
  private sceneTex: WebGLTexture | null = null;

  private brightFbo: WebGLFramebuffer | null = null;
  private brightTex: WebGLTexture | null = null;

  private bloomFboA: WebGLFramebuffer | null = null;
  private bloomTexA: WebGLTexture | null = null;

  private bloomFboB: WebGLFramebuffer | null = null;
  private bloomTexB: WebGLTexture | null = null;

  public faceVfxFbo: WebGLFramebuffer | null = null;

  // Adaptive Quality Guard
  private rollingFrameTimes: number[] = [];
  public resolutionScale = 1.0;
  private lastQualityCheck = 0;

  // FX Timing
  private impactTimer = 0.0;
  private chromaticAberration = 0.0;
  private activationShock = 0.0;

  // Offscreen dimensions
  private fboWidth = 1280;
  private fboHeight = 720;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.initShaders();
    this.initQuad();
    this.initTextures();
    this.initFbos(1280, 720);
  }

  private initShaders(): void {
    this.compositeProg = this.createProgram(QUAD_VS, COMPOSITE_FS);
    this.postProg = this.createProgram(QUAD_VS, POST_FS);
    this.brightProg = this.createProgram(QUAD_VS, BRIGHT_PASS_FS);
    this.blurProg = this.createProgram(QUAD_VS, BLUR_FS);
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, vsSource);
    gl.compileShader(vs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      throw new Error(`Composite VS error: ${gl.getShaderInfoLog(vs)}`);
    }

    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fs, fsSource);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      throw new Error(`Composite FS error: ${gl.getShaderInfoLog(fs)}`);
    }

    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Composite Prog link error: ${gl.getProgramInfoLog(prog)}`);
    }

    return prog;
  }

  private initQuad(): void {
    const gl = this.gl;
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);

    const vertices = new Float32Array([
      // pos: x, y, uv: u, v
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
      -1,  1, 0, 1,
       1, -1, 1, 0,
       1,  1, 1, 1,
    ]);

    this.quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 4 * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 4 * 4, 2 * 4);

    gl.bindVertexArray(null);
  }

  private initTextures(): void {
    const gl = this.gl;

    const createTex = (filter = gl.LINEAR) => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };

    this.webcamTex = createTex();
    this.maskTex = createTex();
    this.hairMaskTex = createTex();
    this.domainBgTex = createTex();
    this.overlayTex = createTex();
    this.faceVfxTex = createTex();
  }

  public initFbos(width: number, height: number): void {
    const gl = this.gl;
    this.fboWidth = width;
    this.fboHeight = height;

    const createFbo = (w: number, h: number) => {
      const fbo = gl.createFramebuffer()!;
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex };
    };

    // Clean existing FBOs
    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo);
    if (this.brightFbo) gl.deleteFramebuffer(this.brightFbo);
    if (this.bloomFboA) gl.deleteFramebuffer(this.bloomFboA);
    if (this.bloomFboB) gl.deleteFramebuffer(this.bloomFboB);
    if (this.faceVfxFbo) gl.deleteFramebuffer(this.faceVfxFbo);

    const s = createFbo(width, height);
    this.sceneFbo = s.fbo;
    this.sceneTex = s.tex;

    const br = createFbo(Math.floor(width / 2), Math.floor(height / 2));
    this.brightFbo = br.fbo;
    this.brightTex = br.tex;

    const bA = createFbo(Math.floor(width / 4), Math.floor(height / 4));
    this.bloomFboA = bA.fbo;
    this.bloomTexA = bA.tex;

    const bB = createFbo(Math.floor(width / 4), Math.floor(height / 4));
    this.bloomFboB = bB.fbo;
    this.bloomTexB = bB.tex;

    const fv = createFbo(width, height);
    this.faceVfxFbo = fv.fbo;
    this.faceVfxTex = fv.tex;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Uploads webcam video frame to pre-allocated texture.
   */
  public uploadWebcam(video: HTMLVideoElement): void {
    const gl = this.gl;
    if (!this.webcamTex || video.readyState < 2) return;
    gl.bindTexture(gl.TEXTURE_2D, this.webcamTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  /**
   * Uploads multiclass / single-class mask directly to R8 texture.
   */
  public uploadMask(maskData: Float32Array, width: number, height: number, isHair = false): void {
    const gl = this.gl;
    const targetTex = isHair ? this.hairMaskTex : this.maskTex;
    if (!targetTex) return;

    // Convert Float32 [0..1] to Uint8 [0..255] in pre-allocated buffer
    const uint8 = new Uint8Array(maskData.length);
    for (let i = 0; i < maskData.length; i++) {
      uint8[i] = (Math.max(0.0, Math.min(1.0, maskData[i])) * 255) | 0;
    }

    gl.bindTexture(gl.TEXTURE_2D, targetTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, uint8);
  }

  /**
   * Uploads 2D canvas (Domain background or particles overlay) to WebGL texture.
   */
  public uploadCanvasTexture(canvas: HTMLCanvasElement, target: 'DOMAIN_BG' | 'OVERLAY'): void {
    const gl = this.gl;
    const tex = target === 'DOMAIN_BG' ? this.domainBgTex : this.overlayTex;
    if (!tex) return;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  /**
   * Triggers the MAPPA impact frame sequence (110ms total) and activation shockwave.
   */
  public triggerImpactFrames(): void {
    this.impactTimer = 0.110;
    this.chromaticAberration = 1.0;
    this.activationShock = 1.0;
  }

  /**
   * Adaptive Quality Guard:
   * Dynamically downscales internal resolution if frame times exceed 20ms (>50 FPS locked).
   */
  public updateAdaptiveQuality(frameTimeMs: number): void {
    this.rollingFrameTimes.push(frameTimeMs);
    if (this.rollingFrameTimes.length > 30) this.rollingFrameTimes.shift();

    const now = performance.now();
    if (now - this.lastQualityCheck > 800) {
      this.lastQualityCheck = now;
      const avg = this.rollingFrameTimes.reduce((a, b) => a + b, 0) / this.rollingFrameTimes.length;
      if (avg > 20.0 && this.resolutionScale > 0.75) {
        this.resolutionScale = 0.75; // Scale down for smooth 60 FPS on integrated GPUs
      } else if (avg < 15.5 && this.resolutionScale < 1.0) {
        this.resolutionScale = 1.0;  // Scale back up to native resolution
      }
    }
  }

  /**
   * Full multi-pass composite and post-processing pipeline.
   */
  public compositeAndPostProcess(
    targetCanvas: HTMLCanvasElement,
    activeDomain: DomainId,
    transformProgress: number,
    time: number,
    headX: number,
    headY: number,
    isSimulationMode: boolean,
    ultraQuality: boolean,
    dt: number,
    coverScale: [number, number] = [1, 1],
    coverOffset: [number, number] = [0, 0],
    hasMask = true
  ): void {
    const gl = this.gl;
    const isDomainActive = activeDomain !== 'NONE';

    // Update timers
    if (this.impactTimer > 0) {
      this.impactTimer = Math.max(0, this.impactTimer - dt);
    }
    if (this.chromaticAberration > 0) {
      this.chromaticAberration = Math.max(0, this.chromaticAberration - dt * 2.5);
    }
    if (this.activationShock > 0) {
      this.activationShock = Math.max(0, this.activationShock - dt * 1.65);
    }

    const targetW = Math.floor(targetCanvas.width * this.resolutionScale);
    const targetH = Math.floor(targetCanvas.height * this.resolutionScale);

    if (this.fboWidth !== targetW || this.fboHeight !== targetH) {
      this.initFbos(targetW, targetH);
    }

    const meta = DOMAIN_METADATA[activeDomain];
    const accentRgb = this.hexToRgb(meta ? meta.accentColor : '#38bdf8');
    const isShrineOrVolcano = activeDomain === 'MALEVOLENT_SHRINE' || activeDomain === 'COFFIN_IRON_MOUNTAIN';

    // PASS 1: Scene Composite -> sceneFbo
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.viewport(0, 0, targetW, targetH);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (this.compositeProg && this.quadVao) {
      gl.useProgram(this.compositeProg);
      gl.bindVertexArray(this.quadVao);

      // Bind all textures
      this.bindTex(0, this.webcamTex!, 'uWebcam', this.compositeProg);
      this.bindTex(1, this.maskTex!, 'uMask', this.compositeProg);
      this.bindTex(2, this.hairMaskTex!, 'uHairMask', this.compositeProg);
      this.bindTex(3, this.domainBgTex!, 'uDomainBg', this.compositeProg);
      this.bindTex(4, this.bloomTexB || this.domainBgTex!, 'uBlurredBg', this.compositeProg);
      this.bindTex(5, this.faceVfxTex!, 'uFaceVfx', this.compositeProg);
      this.bindTex(6, this.overlayTex!, 'uOverlays', this.compositeProg);

      gl.uniform2f(gl.getUniformLocation(this.compositeProg, 'uResolution'), targetW, targetH);
      gl.uniform2f(gl.getUniformLocation(this.compositeProg, 'uHeadOffset'), headX, headY);
      gl.uniform2f(gl.getUniformLocation(this.compositeProg, 'uCoverScale'), coverScale[0], coverScale[1]);
      gl.uniform2f(gl.getUniformLocation(this.compositeProg, 'uCoverOffset'), coverOffset[0], coverOffset[1]);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uDomainId'), this.getDomainNumericId(activeDomain));
      gl.uniform3f(gl.getUniformLocation(this.compositeProg, 'uAccentColor'), accentRgb[0], accentRgb[1], accentRgb[2]);
      gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uTransformProgress'), transformProgress);
      gl.uniform1f(gl.getUniformLocation(this.compositeProg, 'uTime'), time);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uIsDomainActive'), isDomainActive ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uSimulationMode'), isSimulationMode ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uCinematicFxUltra'), ultraQuality ? 1 : 0);
      gl.uniform1i(gl.getUniformLocation(this.compositeProg, 'uHasMask'), hasMask ? 1 : 0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // PASS 2 & 3: Dual-Kawase Bloom (if ultra quality)
    if (ultraQuality && isDomainActive && this.brightProg && this.blurProg) {
      // 2A: Bright-pass extract -> brightFbo
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.brightFbo);
      gl.viewport(0, 0, Math.floor(targetW / 2), Math.floor(targetH / 2));
      gl.useProgram(this.brightProg);
      this.bindTex(0, this.sceneTex!, 'uSource', this.brightProg);
      gl.uniform1f(gl.getUniformLocation(this.brightProg, 'uThreshold'), 0.72);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // 2B: Downsample & blur -> bloomFboA
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboA);
      gl.viewport(0, 0, Math.floor(targetW / 4), Math.floor(targetH / 4));
      gl.useProgram(this.blurProg);
      this.bindTex(0, this.brightTex!, 'uSource', this.blurProg);
      gl.uniform2f(gl.getUniformLocation(this.blurProg, 'uOffset'), 2.5 / (targetW / 4), 2.5 / (targetH / 4));
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // 2C: Upsample & blur -> bloomFboB
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFboB);
      gl.viewport(0, 0, Math.floor(targetW / 4), Math.floor(targetH / 4));
      this.bindTex(0, this.bloomTexA!, 'uSource', this.blurProg);
      gl.uniform2f(gl.getUniformLocation(this.blurProg, 'uOffset'), 1.8 / (targetW / 4), 1.8 / (targetH / 4));
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // FINAL PASS: Post-Processing -> Screen Canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, targetCanvas.width, targetCanvas.height);

    if (this.postProg && this.quadVao) {
      gl.useProgram(this.postProg);
      gl.bindVertexArray(this.quadVao);

      this.bindTex(0, this.sceneTex!, 'uScene', this.postProg);
      this.bindTex(1, this.bloomTexB || this.sceneTex!, 'uBloom', this.postProg);

      gl.uniform2f(gl.getUniformLocation(this.postProg, 'uResolution'), targetCanvas.width, targetCanvas.height);
      gl.uniform1i(gl.getUniformLocation(this.postProg, 'uDomainId'), this.getDomainNumericId(activeDomain));
      gl.uniform1f(gl.getUniformLocation(this.postProg, 'uTime'), time);
      gl.uniform1f(gl.getUniformLocation(this.postProg, 'uAberrationStrength'), this.chromaticAberration);
      gl.uniform1f(gl.getUniformLocation(this.postProg, 'uHeatShimmer'), isShrineOrVolcano ? 1.0 : 0.0);
      gl.uniform1f(gl.getUniformLocation(this.postProg, 'uImpactTime'), this.impactTimer);
      gl.uniform1f(gl.getUniformLocation(this.postProg, 'uActivationShock'), this.activationShock);
      gl.uniform1i(gl.getUniformLocation(this.postProg, 'uCinematicFxUltra'), ultraQuality ? 1 : 0);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);
    }
  }

  private bindTex(slot: number, tex: WebGLTexture, uniformName: string, prog: WebGLProgram): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(prog, uniformName), slot);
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
    if (this.quadVao) gl.deleteVertexArray(this.quadVao);
    if (this.quadBuffer) gl.deleteBuffer(this.quadBuffer);
    if (this.compositeProg) gl.deleteProgram(this.compositeProg);
    if (this.postProg) gl.deleteProgram(this.postProg);
    if (this.brightProg) gl.deleteProgram(this.brightProg);
    if (this.blurProg) gl.deleteProgram(this.blurProg);

    const delTex = (t: WebGLTexture | null) => t && gl.deleteTexture(t);
    delTex(this.webcamTex);
    delTex(this.maskTex);
    delTex(this.hairMaskTex);
    delTex(this.domainBgTex);
    delTex(this.overlayTex);
    delTex(this.faceVfxTex);
    delTex(this.sceneTex);
    delTex(this.brightTex);
    delTex(this.bloomTexA);
    delTex(this.bloomTexB);

    const delFbo = (f: WebGLFramebuffer | null) => f && gl.deleteFramebuffer(f);
    delFbo(this.sceneFbo);
    delFbo(this.brightFbo);
    delFbo(this.bloomFboA);
    delFbo(this.bloomFboB);
    delFbo(this.faceVfxFbo);
  }
}
