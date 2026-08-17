"use client";

/**
 * Busca por voz (RC 1.0 Final) — Web Speech API nativa do navegador, pt-BR.
 * Zero dependência externa, zero servidor, zero IA nossa: o reconhecimento é
 * do próprio navegador (Chrome/Edge/Android). Onde a API não existe
 * (Firefox/iOS Safari), o app informa com honestidade e segue normal.
 */
import { useCallback, useEffect, useRef, useState } from "react";

// A Web Speech API ainda é prefixada em Chromium.
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition as new () => SpeechRecognitionLike) ?? (w.webkitSpeechRecognition as new () => SpeechRecognitionLike) ?? null;
}

const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed": "Permita o acesso ao microfone nas configurações do navegador para buscar por voz.",
  "service-not-allowed": "O reconhecimento de voz está bloqueado neste navegador.",
  "no-speech": "Não ouvi nada — tente falar de novo, mais perto do microfone.",
  "audio-capture": "Não encontrei um microfone neste dispositivo.",
  network: "O reconhecimento de voz precisa de internet. Verifique sua conexão.",
};

export interface VoiceSearch {
  supported: boolean;
  listening: boolean;
  /** Começa a ouvir; chama onResult com a transcrição final. */
  start(): void;
  stop(): void;
}

export function useVoiceSearch(onResult: (transcript: string) => void, onFeedback: (message: string) => void): VoiceSearch {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onResultRef = useRef(onResult);
  const onFeedbackRef = useRef(onFeedback);
  onResultRef.current = onResult;
  onFeedbackRef.current = onFeedback;

  useEffect(() => {
    setSupported(getRecognitionCtor() !== null);
    return () => recRef.current?.abort();
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      onFeedbackRef.current("Busca por voz não é suportada neste navegador — use Chrome ou Edge.");
      return;
    }
    if (recRef.current) recRef.current.abort();
    const rec = new Ctor();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript?.trim();
      if (transcript) onResultRef.current(transcript);
      else onFeedbackRef.current(ERROR_MESSAGES["no-speech"]);
    };
    rec.onerror = (e) => {
      setListening(false);
      // "aborted" = o próprio app parou (troca de estado) — não é erro do usuário.
      if (e.error !== "aborted") {
        onFeedbackRef.current(ERROR_MESSAGES[e.error] ?? "Não consegui ouvir agora. Tente novamente.");
      }
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      onFeedbackRef.current("Não consegui iniciar o microfone. Tente novamente.");
    }
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  return { supported, listening, start, stop };
}
