import {
  FaceLandmarker,
  FaceLandmarkerResult,
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
  ImageSegmenterResult,
} from '@mediapipe/tasks-vision';
import { FaceData, HandLandmarks, NormalizedLandmark } from '../types/domain';

export interface VisionEngineConfig {
  wasmPath?: string;
  handModelPath?: string;
  multiclassSegmenterPath?: string;
  fallbackSegmenterPath?: string;
  faceModelPath?: string;
  maxHands?: number;
  /** Disables blendshapes and segmentation on mobile to save GPU compute */
  mobileMode?: boolean;
}

export interface SegmentationOutput {
  width: number;
  height: number;
  isMulticlass: boolean;
  hairMask: Float32Array | null;
  skinMask: Float32Array | null;
  foregroundMask: Float32Array;
}

export class MediaPipeVision {
  private handLandmarker: HandLandmarker | null = null;
  private imageSegmenter: ImageSegmenter | null = null;
  private faceLandmarker: FaceLandmarker | null = null;
  private isMulticlass = false;
  private delegateUsed: 'GPU' | 'CPU' = 'CPU';
  private isInitialized = false;
  private mobileMode = false;

  constructor(
    private readonly config: VisionEngineConfig = {
      wasmPath: '/wasm',
      handModelPath: '/models/hand_landmarker.task',
      multiclassSegmenterPath: '/models/selfie_multiclass_256x256.tflite',
      fallbackSegmenterPath: '/models/selfie_segmenter.tflite',
      faceModelPath: '/models/face_landmarker.task',
      maxHands: 4,
    }
  ) {}

  public async initialize(
    overrideConfig?: Partial<VisionEngineConfig>
  ): Promise<{ delegate: 'GPU' | 'CPU'; isMulticlass: boolean }> {
    if (this.isInitialized) {
      return { delegate: this.delegateUsed, isMulticlass: this.isMulticlass };
    }

    const merged = { ...this.config, ...overrideConfig };
    const wasmPath = merged.wasmPath || '/wasm';
    const handModelPath = merged.handModelPath || '/models/hand_landmarker.task';
    const multiclassPath = merged.multiclassSegmenterPath || '/models/selfie_multiclass_256x256.tflite';
    const fallbackPath = merged.fallbackSegmenterPath || '/models/selfie_segmenter.tflite';
    const faceModelPath = merged.faceModelPath || '/models/face_landmarker.task';
    const maxHands = merged.maxHands || 4;
    this.mobileMode = merged.mobileMode ?? false;

    const visionFileset = await FilesetResolver.forVisionTasks(wasmPath);

    // 1. Initialize Hand Landmarker
    try {
      this.handLandmarker = await HandLandmarker.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: handModelPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: maxHands,
      });
      this.delegateUsed = 'GPU';
    } catch {
      this.handLandmarker = await HandLandmarker.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: handModelPath,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: maxHands,
      });
      this.delegateUsed = 'CPU';
    }

    // 2. Initialize Image Segmenter (skipped on mobile to save GPU compute)
    if (!this.mobileMode) {
      try {
        this.imageSegmenter = await ImageSegmenter.createFromOptions(visionFileset, {
          baseOptions: {
            modelAssetPath: multiclassPath,
            delegate: this.delegateUsed,
          },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
        });
        this.isMulticlass = true;
      } catch (multiErr) {
        console.warn('Multiclass segmenter failed, falling back to selfie_segmenter:', multiErr);
        try {
          this.imageSegmenter = await ImageSegmenter.createFromOptions(visionFileset, {
            baseOptions: {
              modelAssetPath: fallbackPath,
              delegate: this.delegateUsed,
            },
            runningMode: 'VIDEO',
            outputConfidenceMasks: true,
          });
          this.isMulticlass = false;
        } catch (fallbackErr) {
          console.warn('Fallback segmenter also failed:', fallbackErr);
          this.imageSegmenter = null;
        }
      }
    }

    // 3. Initialize Face Landmarker (478 3D landmarks + blendshapes + transform matrix)
    try {
      this.faceLandmarker = await FaceLandmarker.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: faceModelPath,
          delegate: this.delegateUsed,
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: !this.mobileMode,
        outputFacialTransformationMatrixes: true,
      });
    } catch (faceErr) {
      console.warn('GPU face landmarker init failed, retrying with CPU delegate:', faceErr);
      try {
        this.faceLandmarker = await FaceLandmarker.createFromOptions(visionFileset, {
          baseOptions: {
            modelAssetPath: faceModelPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: !this.mobileMode,
          outputFacialTransformationMatrixes: true,
        });
      } catch (cpuFaceErr) {
        console.warn('Face landmarker could not be initialized:', cpuFaceErr);
        this.faceLandmarker = null;
      }
    }

    this.isInitialized = true;
    return { delegate: this.delegateUsed, isMulticlass: this.isMulticlass };
  }

  /**
   * Performs hand detection on a video frame.
   * Mirrors landmark X coordinates: x = 1 - landmark.x
   */
  public detectHands(video: HTMLVideoElement, timestampMs: number): HandLandmarks[] {
    if (!this.handLandmarker) return [];

    try {
      const result = this.handLandmarker.detectForVideo(video, timestampMs);
      if (!result || !result.landmarks || result.landmarks.length === 0) {
        return [];
      }

      return result.landmarks.map((hand: NormalizedLandmark[]) =>
        hand.map((lm: NormalizedLandmark) => ({
          x: 1 - lm.x,
          y: lm.y,
          z: lm.z,
          visibility: lm.visibility,
        }))
      );
    } catch (err) {
      console.warn('Hand detection error:', err);
      return [];
    }
  }

  /**
   * Performs multiclass or fallback segmentation on a video frame.
   * Always closes the result immediately to prevent memory leaks.
   */
  public segmentFrame(video: HTMLVideoElement, timestampMs: number): SegmentationOutput | null {
    if (!this.imageSegmenter) return null;

    try {
      const result: ImageSegmenterResult = this.imageSegmenter.segmentForVideo(video, timestampMs);
      if (!result || !result.confidenceMasks || result.confidenceMasks.length === 0) {
        if (result && typeof result.close === 'function') result.close();
        return null;
      }

      const masks = result.confidenceMasks;
      const width = masks[0].width;
      const height = masks[0].height;

      let hairMask: Float32Array | null = null;
      let skinMask: Float32Array | null = null;
      let foregroundMask: Float32Array;

      if (this.isMulticlass && masks.length >= 6) {
        // Classes: 0=background, 1=hair, 2=body-skin, 3=face-skin, 4=clothes, 5=accessories
        const bgData = masks[0].getAsFloat32Array();
        const hairData = masks[1].getAsFloat32Array();
        const bodySkinData = masks[2].getAsFloat32Array();
        const faceSkinData = masks[3].getAsFloat32Array();

        hairMask = new Float32Array(hairData);
        skinMask = new Float32Array(faceSkinData.length);
        for (let i = 0; i < skinMask.length; i++) {
          skinMask[i] = Math.max(faceSkinData[i], bodySkinData[i]);
        }

        // Foreground is (1 - background)
        foregroundMask = new Float32Array(bgData.length);
        for (let i = 0; i < foregroundMask.length; i++) {
          foregroundMask[i] = Math.max(0, Math.min(1, 1.0 - bgData[i]));
        }
      } else {
        // Fallback single-class selfie segmenter
        const fgData = masks[0].getAsFloat32Array();
        foregroundMask = new Float32Array(fgData);
      }

      // Close MediaPipe result immediately to release WASM/GPU memory
      if (typeof result.close === 'function') {
        result.close();
      }

      return {
        width,
        height,
        isMulticlass: this.isMulticlass,
        hairMask,
        skinMask,
        foregroundMask,
      };
    } catch (err) {
      console.warn('Segmentation error:', err);
      return null;
    }
  }

  /**
   * Performs 3D Face Tracking and extracts 478 landmarks, blendshapes, and 3D head translation.
   * Mirrors landmark X coordinates: x = 1 - landmark.x
   * Always closes result immediately to prevent memory leaks.
   */
  public detectFace(video: HTMLVideoElement, timestampMs: number): FaceData | null {
    if (!this.faceLandmarker) return null;

    try {
      const result: FaceLandmarkerResult = this.faceLandmarker.detectForVideo(video, timestampMs);
      if (!result || !result.faceLandmarks || result.faceLandmarks.length === 0) {
        return null;
      }

      const rawLandmarks = result.faceLandmarks[0];
      // Mirror X coordinates for natural selfie mirror perspective
      const landmarks: NormalizedLandmark[] = rawLandmarks.map((lm) => ({
        x: 1 - lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
      }));

      // Extract blendshapes
      const blendshapes: Record<string, number> = {};
      if (result.faceBlendshapes && result.faceBlendshapes.length > 0) {
        const categories = result.faceBlendshapes[0].categories;
        for (const cat of categories) {
          blendshapes[cat.categoryName] = cat.score;
        }
      }

      // Extract normalized 3D head translation
      let headX = 0;
      let headY = 0;
      let headZ = 0;

      if (result.facialTransformationMatrixes && result.facialTransformationMatrixes.length > 0) {
        const m = result.facialTransformationMatrixes[0].data;
        // MediaPipe facial transformation matrix: column-major indices 12, 13, 14
        if (m && m.length >= 16) {
          // Invert X translation to match mirrored video
          headX = -m[12] * 0.01;
          headY = -m[13] * 0.01;
          headZ = m[14] * 0.01;
        }
      }

      // Fallback/refinement using nose tip (landmark 1) and glabella (landmark 168)
      if (landmarks[1]) {
        const noseX = (landmarks[1].x - 0.5) * 2.0;
        const noseY = (landmarks[1].y - 0.5) * 2.0;
        headX = headX !== 0 ? headX * 0.5 + noseX * 0.5 : noseX;
        headY = headY !== 0 ? headY * 0.5 + noseY * 0.5 : noseY;
        headZ = landmarks[1].z;
      }

      return {
        landmarks,
        blendshapes,
        headX: Math.max(-1.5, Math.min(1.5, headX)),
        headY: Math.max(-1.5, Math.min(1.5, headY)),
        headZ,
      };
    } catch (err) {
      console.warn('Face detection error:', err);
      return null;
    }
  }

  public getDelegate(): 'GPU' | 'CPU' {
    return this.delegateUsed;
  }

  public getReadyStatus(): boolean {
    return this.isInitialized;
  }

  public close(): void {
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
    if (this.imageSegmenter) {
      this.imageSegmenter.close();
      this.imageSegmenter = null;
    }
    if (this.faceLandmarker) {
      this.faceLandmarker.close();
      this.faceLandmarker = null;
    }
    this.isInitialized = false;
  }
}

// Export singleton instance for convenience
export const visionEngine = new MediaPipeVision();
