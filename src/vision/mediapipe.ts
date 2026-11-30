import {
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
  ImageSegmenterResult,
} from '@mediapipe/tasks-vision';
import { HandLandmarks, NormalizedLandmark } from '../types/domain';

export interface VisionEngineConfig {
  wasmPath?: string;
  handModelPath?: string;
  segmenterModelPath?: string;
  maxHands?: number;
}

export class MediaPipeVision {
  private handLandmarker: HandLandmarker | null = null;
  private imageSegmenter: ImageSegmenter | null = null;
  private delegateUsed: 'GPU' | 'CPU' = 'CPU';
  private isInitialized = false;

  constructor(
    private readonly config: VisionEngineConfig = {
      wasmPath: '/wasm',
      handModelPath: '/models/hand_landmarker.task',
      segmenterModelPath: '/models/selfie_segmenter.tflite',
      maxHands: 4,
    }
  ) {}

  public async initialize(): Promise<{ delegate: 'GPU' | 'CPU' }> {
    if (this.isInitialized) {
      return { delegate: this.delegateUsed };
    }

    const wasmPath = this.config.wasmPath || '/wasm';
    const handModelPath = this.config.handModelPath || '/models/hand_landmarker.task';
    const segmenterModelPath = this.config.segmenterModelPath || '/models/selfie_segmenter.tflite';
    const maxHands = this.config.maxHands || 4;

    const visionFileset = await FilesetResolver.forVisionTasks(wasmPath);

    // Attempt GPU initialization first; fallback to CPU on failure
    try {
      this.handLandmarker = await HandLandmarker.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: handModelPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: maxHands,
      });

      this.imageSegmenter = await ImageSegmenter.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: segmenterModelPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
      });

      this.delegateUsed = 'GPU';
    } catch (gpuError) {
      console.warn(
        'GPU delegate initialization failed. Falling back to CPU delegate:',
        gpuError
      );

      this.handLandmarker = await HandLandmarker.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: handModelPath,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: maxHands,
      });

      this.imageSegmenter = await ImageSegmenter.createFromOptions(visionFileset, {
        baseOptions: {
          modelAssetPath: segmenterModelPath,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        outputConfidenceMasks: true,
      });

      this.delegateUsed = 'CPU';
    }

    this.isInitialized = true;
    return { delegate: this.delegateUsed };
  }

  /**
   * Performs hand detection on a video frame.
   * Immediately mirrors every detected landmark X-coordinate:
   * x = 1 - landmark.x
   * so all downstream math and drawing use unmirrored screen coordinates.
   */
  public detectHands(video: HTMLVideoElement, timestampMs: number): HandLandmarks[] {
    if (!this.handLandmarker) {
      return [];
    }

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
  }

  /**
   * Performs selfie segmentation on a video frame.
   */
  public segment(
    video: HTMLVideoElement,
    timestampMs: number,
    callback?: (result: ImageSegmenterResult) => void
  ): ImageSegmenterResult | null {
    if (!this.imageSegmenter) {
      return null;
    }

    if (callback) {
      this.imageSegmenter.segmentForVideo(video, timestampMs, callback);
      return null;
    }

    return this.imageSegmenter.segmentForVideo(video, timestampMs);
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
    this.isInitialized = false;
  }
}

// Export singleton instance for convenience
export const visionEngine = new MediaPipeVision();
