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
  faceModelPath?: string;
  segmenterModelPath?: string;
  maxHands?: number;
}

export interface PersonMaskOutput {
  width: number;
  height: number;
  mask: Float32Array;
}

export class MediaPipeVision {
  private handLandmarker: HandLandmarker | null = null;
  private faceLandmarker: FaceLandmarker | null = null;
  private imageSegmenter: ImageSegmenter | null = null;
  private delegateUsed: 'GPU' | 'CPU' = 'CPU';
  private isInitialized = false;

  constructor(
    private readonly config: VisionEngineConfig = {
      wasmPath: '/wasm',
      handModelPath: '/models/hand_landmarker.task',
      faceModelPath: '/models/face_landmarker.task',
      segmenterModelPath: '/models/selfie_segmenter.tflite',
      maxHands: 1,
    }
  ) {}

  public async initialize(
    overrideConfig?: Partial<VisionEngineConfig>
  ): Promise<{ delegate: 'GPU' | 'CPU' }> {
    if (this.isInitialized) {
      return { delegate: this.delegateUsed };
    }

    const merged = { ...this.config, ...overrideConfig };
    const wasmPath = merged.wasmPath || '/wasm';
    const handModelPath = merged.handModelPath || '/models/hand_landmarker.task';
    const faceModelPath = merged.faceModelPath || '/models/face_landmarker.task';
    const segmenterPath = merged.segmenterModelPath || '/models/selfie_segmenter.tflite';
    const maxHands = merged.maxHands ?? 1;

    const visionFileset = await FilesetResolver.forVisionTasks(wasmPath);

    // 1. Hand Landmarker (numHands: 1 for fast 60 FPS switching)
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

    // 2. Lightweight GPU Person Segmenter (selfie_segmenter.tflite, 244KB)
    try {
      this.imageSegmenter = await ImageSegmenter.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: segmenterPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    } catch {
      try {
        this.imageSegmenter = await ImageSegmenter.createFromOptions(visionFileset, {
          baseOptions: {
            modelAssetPath: segmenterPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      } catch (segErr) {
        console.warn('Person segmenter failed to initialize:', segErr);
        this.imageSegmenter = null;
      }
    }

    // 3. Face Landmarker (numFaces: 1, outputFaceBlendshapes: false)
    try {
      this.faceLandmarker = await FaceLandmarker.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: faceModelPath,
          delegate: this.delegateUsed,
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
    } catch {
      try {
        this.faceLandmarker = await FaceLandmarker.createFromOptions(visionFileset, {
          baseOptions: {
            modelAssetPath: faceModelPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
      } catch (cpuFaceErr) {
        console.warn('Face landmarker could not be initialized:', cpuFaceErr);
        this.faceLandmarker = null;
      }
    }

    this.isInitialized = true;
    return { delegate: this.delegateUsed };
  }

  /**
   * Performs hand detection on a video frame.
   * Returns raw MediaPipe normalized [0..1] top-left landmarks (mapped via videoNormToCanvasPx).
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
          x: lm.x,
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
   * Performs lightweight person segmentation on a video frame.
   * Always closes the MediaPipe result immediately to prevent memory leaks.
   */
  public segmentPerson(video: HTMLVideoElement, timestampMs: number): PersonMaskOutput | null {
    if (!this.imageSegmenter) return null;

    try {
      const result: ImageSegmenterResult = this.imageSegmenter.segmentForVideo(video, timestampMs);
      if (!result) return null;

      if (result.confidenceMasks && result.confidenceMasks.length > 0) {
        const m = result.confidenceMasks[0];
        const width = m.width;
        const height = m.height;
        const mask = new Float32Array(m.getAsFloat32Array());
        if (typeof result.close === 'function') result.close();
        return { width, height, mask };
      }

      if (result.categoryMask) {
        const m = result.categoryMask;
        const width = m.width;
        const height = m.height;
        const raw = m.getAsUint8Array();
        const mask = new Float32Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
          mask[i] = raw[i] > 0 ? 1.0 : 0.0;
        }
        if (typeof result.close === 'function') result.close();
        return { width, height, mask };
      }

      if (typeof result.close === 'function') result.close();
      return null;
    } catch (err) {
      console.warn('Segmentation error:', err);
      return null;
    }
  }

  /**
   * Performs 3D Face Tracking and extracts 478+ landmarks.
   * Returns raw MediaPipe normalized [0..1] top-left landmarks (mapped via videoNormToCanvasPx).
   */
  public detectFace(video: HTMLVideoElement, timestampMs: number): FaceData | null {
    if (!this.faceLandmarker) return null;

    try {
      const result: FaceLandmarkerResult = this.faceLandmarker.detectForVideo(video, timestampMs);
      if (!result || !result.faceLandmarks || result.faceLandmarks.length === 0) {
        return null;
      }

      const rawLandmarks = result.faceLandmarks[0];
      const landmarks: NormalizedLandmark[] = rawLandmarks.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
      }));

      const nose = landmarks[1];
      const headX = nose ? Math.max(-1.5, Math.min(1.5, ((1 - nose.x) - 0.5) * 2.0)) : 0;
      const headY = nose ? Math.max(-1.5, Math.min(1.5, (nose.y - 0.5) * 2.0)) : 0;
      const headZ = nose ? nose.z : 0;

      return {
        landmarks,
        blendshapes: {},
        headX,
        headY,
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

export const visionEngine = new MediaPipeVision();
