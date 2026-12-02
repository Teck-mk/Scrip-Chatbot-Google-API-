import type {
  MemoryItem,
  ProjectItem,
  ScienceDomain,
  ScripSettings,
  VoiceName,
} from '../types/scrip';

export interface VoiceSessionCallbacks {
  onReady?: (model: string, voiceName: string) => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onInputAudioLevel?: (level: number) => void;
  onOutputAudioLevel?: (level: number) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onTurnComplete?: () => void;
  onInterrupted?: () => void;
  onError?: (message: string) => void;
  onClosed?: () => void;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export class GeminiLiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextStartTime = 0;
  private muted = false;
  private closed = false;
  private levelRafId = 0;
  private speechRate = 1.0;
  private allowInterrupt = true;
  private callbacks: VoiceSessionCallbacks;

  constructor(callbacks: VoiceSessionCallbacks) {
    this.callbacks = callbacks;
  }

  public async connect(options: {
    voiceName: VoiceName;
    voiceExtendedThinking: boolean;
    speechRate: number;
    allowVoiceInterrupt: boolean;
    scienceDomain: ScienceDomain;
    settings: ScripSettings;
    project?: ProjectItem | null;
    memories?: MemoryItem[];
  }): Promise<void> {
    this.closed = false;
    this.speechRate = options.speechRate || 1.0;
    this.allowInterrupt = options.allowVoiceInterrupt;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Mikrofonzugriff wird von diesem Browser nicht unterstützt.');
    }

    // Request microphone permission explicitly on user interaction
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.inputCtx = new AudioCtx({ sampleRate: 16000 });
    this.outputCtx = new AudioCtx({ sampleRate: 24000 });

    if (this.inputCtx.state === 'suspended') await this.inputCtx.resume();
    if (this.outputCtx.state === 'suspended') await this.outputCtx.resume();

    this.outputAnalyser = this.outputCtx.createAnalyser();
    this.outputAnalyser.fftSize = 256;
    this.outputAnalyser.connect(this.outputCtx.destination);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/live`;
    this.ws = new WebSocket(wsUrl);

    await new Promise<void>((resolve, reject) => {
      if (!this.ws) return reject(new Error('WebSocket konnte nicht initialisiert werden.'));
      const timeout = window.setTimeout(() => {
        reject(new Error('Zeitüberschreitung beim Verbinden mit Gemini Live.'));
      }, 15000);

      this.ws.onopen = () => {
        window.clearTimeout(timeout);
        this.ws?.send(
          JSON.stringify({
            type: 'init',
            voiceName: options.voiceName,
            voiceExtendedThinking: options.voiceExtendedThinking,
            scienceDomain: options.scienceDomain,
            settings: options.settings,
            project: options.project || null,
            memories: options.memories || [],
          })
        );
        resolve();
      };

      this.ws.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('WebSocket-Verbindungsfehler zu /api/live.'));
      };
    });

    if (!this.ws || this.closed) return;

    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        if (msg.type === 'ready') {
          this.callbacks.onReady?.(msg.model, msg.voiceName);
        } else if (msg.type === 'input_transcript' && msg.text) {
          this.callbacks.onInputTranscript?.(msg.text);
        } else if (msg.type === 'output_transcript' && msg.text) {
          this.callbacks.onOutputTranscript?.(msg.text);
        } else if (msg.type === 'audio' && msg.data) {
          this.schedulePcmPlayback(msg.data);
        } else if (msg.type === 'interrupted') {
          this.stopPlaybackQueue();
          this.callbacks.onInterrupted?.();
        } else if (msg.type === 'turn_complete') {
          this.callbacks.onTurnComplete?.();
        } else if (msg.type === 'error') {
          this.callbacks.onError?.(msg.message || 'Fehler in der Live-Sprachsitzung.');
        } else if (msg.type === 'closed') {
          this.callbacks.onClosed?.();
        }
      } catch {
        // ignore malformed packets
      }
    };

    this.ws.onclose = () => {
      if (!this.closed) {
        this.callbacks.onClosed?.();
      }
    };

    // Start microphone PCM capture
    this.sourceNode = this.inputCtx.createMediaStreamSource(this.micStream);
    this.processor = this.inputCtx.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const inputData = e.inputBuffer.getChannelData(0);

      // Compute RMS amplitude for orb LISTENING reactivity
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.min(1, Math.sqrt(sum / inputData.length) * 4.5);
      this.callbacks.onInputAudioLevel?.(this.muted ? 0 : rms);

      if (this.muted) return;
      // Optional local barge-in feedback if user speaks loudly while allowInterrupt is false
      if (!this.allowInterrupt && this.activeSources.size > 0) return;

      const base64 = float32ToPcm16Base64(inputData);
      this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
    };

    this.sourceNode.connect(this.processor);
    // Connect to silent destination gain so onaudioprocess fires without mic feedback
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;
    this.processor.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);

    this.startOutputMeter();
  }

  private schedulePcmPlayback(base64: string) {
    if (!this.outputCtx || !this.outputAnalyser || this.closed) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume();
    }

    const float32 = base64Pcm16ToFloat32(base64);
    if (float32.length === 0) return;

    const buffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = this.speechRate;
    source.connect(this.outputAnalyser);

    const now = this.outputCtx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + 0.02;
    }

    source.start(this.nextStartTime);
    const effectiveDuration = buffer.duration / this.speechRate;
    this.nextStartTime += effectiveDuration;

    this.activeSources.add(source);
    this.callbacks.onSpeakingChange?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onSpeakingChange?.(false);
        this.callbacks.onOutputAudioLevel?.(0);
      }
    };
  }

  private startOutputMeter() {
    if (!this.outputAnalyser) return;
    const dataArray = new Uint8Array(this.outputAnalyser.frequencyBinCount);

    const loop = () => {
      if (this.closed) return;
      if (this.outputAnalyser && this.activeSources.size > 0) {
        this.outputAnalyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sum / dataArray.length) * 3.8);
        this.callbacks.onOutputAudioLevel?.(rms);
      }
      this.levelRafId = requestAnimationFrame(loop);
    };
    this.levelRafId = requestAnimationFrame(loop);
  }

  public stopPlaybackQueue() {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    this.callbacks.onSpeakingChange?.(false);
    this.callbacks.onOutputAudioLevel?.(0);
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.callbacks.onInputAudioLevel?.(0);
    }
  }

  public sendTextPrompt(text: string) {
    if (!this.closed && this.ws && this.ws.readyState === WebSocket.OPEN && text.trim()) {
      this.stopPlaybackQueue();
      this.ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
    }
  }

  public disconnect() {
    this.closed = true;
    cancelAnimationFrame(this.levelRafId);
    this.stopPlaybackQueue();

    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch {
        // ignore
      }
      this.processor = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
  }
}
