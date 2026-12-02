import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send, VolumeX } from 'lucide-react';
import { GeminiLiveVoiceClient } from '../../services/voiceClient';
import { ScripOrb } from '../orb/ScripOrb';
import type {
  MemoryItem,
  OrbState,
  ProjectItem,
  ScienceDomain,
  ScripSettings,
} from '../../types/scrip';

interface TranscriptLine {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface VoiceModeOverlayProps {
  settings: ScripSettings;
  scienceDomain: ScienceDomain;
  activeProject?: ProjectItem | null;
  memories: MemoryItem[];
  onClose: (transcripts: TranscriptLine[]) => void;
}

export const VoiceModeOverlay: React.FC<VoiceModeOverlayProps> = ({
  settings,
  scienceDomain,
  activeProject,
  memories,
  onClose,
}) => {
  const clientRef = useRef<GeminiLiveVoiceClient | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [muted, setMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [activeModel, setActiveModel] = useState<string>('');
  const [transcripts, setTranscripts] = useState<TranscriptLine[]>([]);
  const [textInput, setTextInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [transcripts]);

  const appendTranscript = (role: 'user' | 'assistant', chunk: string) => {
    if (!chunk) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text}${chunk}` },
        ];
      }
      return [...prev, { id: crypto.randomUUID(), role, text: chunk }];
    });
  };

  const startLiveSession = async (isCancelled?: () => boolean) => {
    setErrorMessage('');
    setStatus('connecting');

    const client = new GeminiLiveVoiceClient({
      onReady: (model) => {
        if (isCancelled?.()) {
          client.disconnect();
          return;
        }
        setActiveModel(model);
        setStatus('live');
      },
      onInputTranscript: (text) => {
        if (!isCancelled?.()) appendTranscript('user', text);
      },
      onOutputTranscript: (text) => {
        if (!isCancelled?.()) appendTranscript('assistant', text);
      },
      onInputAudioLevel: (lvl) => {
        if (!isCancelled?.()) setInputLevel(lvl);
      },
      onOutputAudioLevel: (lvl) => {
        if (!isCancelled?.()) setOutputLevel(lvl);
      },
      onSpeakingChange: (speaking) => {
        if (!isCancelled?.()) setIsSpeaking(speaking);
      },
      onInterrupted: () => {
        if (!isCancelled?.()) setIsSpeaking(false);
      },
      onError: (msg) => {
        if (!isCancelled?.()) {
          setErrorMessage(msg);
          setStatus('error');
        }
      },
      onClosed: () => {
        if (!isCancelled?.()) {
          setStatus('idle');
          setIsSpeaking(false);
        }
      },
    });

    clientRef.current = client;
    try {
      await client.connect({
        voiceName: settings.voiceName,
        voiceExtendedThinking: settings.voiceExtendedThinking,
        speechRate: settings.speechRate,
        allowVoiceInterrupt: settings.allowVoiceInterrupt,
        scienceDomain,
        settings,
        project: activeProject,
        memories,
      });
      if (isCancelled?.()) {
        client.disconnect();
        if (clientRef.current === client) clientRef.current = null;
      }
    } catch (err) {
      if (!isCancelled?.()) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Sprachverbindung konnte nicht hergestellt werden.'
        );
        setStatus('error');
      }
      client.disconnect();
      if (clientRef.current === client) clientRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    void startLiveSession(() => cancelled);
    return () => {
      cancelled = true;
      clientRef.current?.disconnect();
      clientRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    clientRef.current?.setMuted(next);
  };

  const handleInterrupt = () => {
    clientRef.current?.stopPlaybackQueue();
    setIsSpeaking(false);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || status !== 'live') return;
    appendTranscript('user', textInput.trim());
    clientRef.current?.sendTextPrompt(textInput.trim());
    setTextInput('');
  };

  const handleClose = () => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    onClose(transcripts);
  };

  const orbState: OrbState =
    status === 'connecting'
      ? 'THINKING'
      : isSpeaking
        ? 'SPEAKING'
        : status === 'live' && !muted
          ? 'LISTENING'
          : 'IDLE';

  const orbAudioLevel = isSpeaking ? outputLevel : muted ? 0 : inputLevel;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#05070c] text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="SCRIP Echtzeit-Sprachmodus"
    >
      {/* Minimal Top Bar */}
      <header className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.06]">
        <div className="flex items-center gap-3 text-sm">
          <span className="font-display font-semibold tracking-wider text-white">SCRIP VOICE</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-xs text-slate-400">
            {status === 'live'
              ? isSpeaking
                ? 'Scrip spricht'
                : muted
                  ? 'Mikrofon stummgeschaltet'
                  : 'Mikrofon aktiv — hört zu'
              : status === 'connecting'
                ? 'Verbindet mit Gemini Live…'
                : 'Bereit zur Sprachaktivierung'}
          </span>
          {activeModel && status === 'live' && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-slate-600">
                ·
              </span>
              <span className="hidden sm:inline text-xs font-mono text-slate-500">
                {activeModel} ({settings.voiceName})
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
        >
          <PhoneOff className="w-3.5 h-3.5 text-rose-400" />
          <span>Beenden</span>
        </button>
      </header>

      {/* Center Stage: Sculptural Orb & Live Transcript */}
      <main className="flex-1 flex flex-col items-center justify-between px-4 py-6 overflow-hidden max-w-4xl w-full mx-auto">
        <div className="flex-1 flex flex-col items-center justify-center">
          <ScripOrb
            state={orbState}
            audioLevel={orbAudioLevel}
            size={280}
            lightweight={settings.lightweightGraphics}
            reducedMotion={settings.reducedMotion}
          />

          {status === 'idle' && (
            <div className="mt-4 text-center space-y-3">
              <p className="text-sm text-slate-400 max-w-md">
                Sitzung beendet. Du kannst die Sprachverbindung jederzeit neu starten.
              </p>
              <button
                type="button"
                onClick={() => void startLiveSession()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2ea8ff] text-slate-950 text-sm font-semibold hover:bg-[#52b8ff] transition-colors whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                <span>Mikrofon aktivieren &amp; sprechen</span>
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="mt-4 max-w-md rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center space-y-3">
              <p className="text-sm text-rose-200">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void startLiveSession()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
              >
                Erneut verbinden
              </button>
            </div>
          )}
        </div>

        {/* Live Transcript Feed */}
        {transcripts.length > 0 && settings.autoTranscribeVoice && (
          <div
            ref={scrollRef}
            className="w-full max-h-44 overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#0a0e18] p-4 space-y-2.5 mb-4"
          >
            {transcripts.map((line) => (
              <div key={line.id} className="text-sm leading-relaxed">
                <span className="font-display font-semibold text-xs tracking-wide mr-2 text-[#38bdf8]">
                  {line.role === 'user' ? 'DU' : 'SCRIP'}:
                </span>
                <span className="text-slate-200">{line.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Controls */}
        {status === 'live' && (
          <div className="w-full flex flex-col sm:flex-row items-center gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleMute}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  muted
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                    : 'bg-white/[0.06] text-white border border-white/10 hover:bg-white/[0.1]'
                }`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#38bdf8]" />}
                <span>{muted ? 'Stumm' : 'Mikrofon an'}</span>
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={handleInterrupt}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/20 text-rose-200 border border-rose-500/30 hover:bg-rose-500/30 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                >
                  <VolumeX className="w-4 h-4" />
                  <span>Unterbrechen</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSendText} className="flex-1 w-full flex items-center gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Optional: Gleichung oder Text direkt einspeisen…"
                className="flex-1 h-10 rounded-xl border border-white/10 bg-[#0b101b] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#2ea8ff]"
              />
              <button
                type="submit"
                disabled={!textInput.trim()}
                className="h-10 w-10 inline-flex items-center justify-center rounded-xl bg-[#2ea8ff] text-slate-950 disabled:opacity-40 hover:bg-[#52b8ff] transition-colors shrink-0"
                aria-label="Text im Sprachmodus senden"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
