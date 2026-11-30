/**
 * The optional on-device name model: OpenAI Privacy Filter, run with
 * ExecuTorch. It is large (roughly 0.8–1.2 GB), so it is only downloaded
 * after the counsellor opts in; the choice is remembered, the model is cached
 * on the phone and works offline afterwards. Letters are never sent to it
 * over the network: inference runs on the phone.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { models, setTelemetryEnabled, usePrivacyFilter } from 'react-native-executorch';
import type { PiiDetector } from '../engine/ports';
import { loadSettings, saveSettings } from './settings';

// No anonymous download analytics from a privacy app.
setTelemetryEnabled(false);

export type PrivacyModelStatus = 'off' | 'downloading' | 'loading' | 'ready' | 'error';

export interface PrivacyModelState {
  status: PrivacyModelStatus;
  /** 0–100 while downloading. */
  progress: number;
  error: string | null;
  detector: PiiDetector | null;
  enable: () => void;
  disable: () => void;
}

const PrivacyModelContext = createContext<PrivacyModelState | null>(null);

const MODEL_LABEL = 'OpenAI Privacy Filter (ExecuTorch, on-device)';

export function PrivacyModelProvider({ children }: { children: ReactNode }) {
  const [optIn, setOptIn] = useState(() => loadSettings().privacyModelOptIn);
  const filter = usePrivacyFilter(models.privacyFilter.OPENAI.DEFAULT, { preventLoad: !optIn });
  const detectPii = filter.detectPii;

  const detector = useMemo<PiiDetector | null>(
    () => (filter.isReady && detectPii ? { label: MODEL_LABEL, detect: (text) => detectPii(text) } : null),
    [filter.isReady, detectPii],
  );

  const enable = useCallback(() => {
    saveSettings({ privacyModelOptIn: true });
    setOptIn(true);
  }, []);
  const disable = useCallback(() => {
    saveSettings({ privacyModelOptIn: false });
    setOptIn(false);
  }, []);

  let status: PrivacyModelStatus = 'off';
  if (optIn) {
    if (filter.error) status = 'error';
    else if (detector) status = 'ready';
    else if (filter.downloadProgress < 100) status = 'downloading';
    else status = 'loading';
  }

  const value = useMemo<PrivacyModelState>(
    () => ({
      status,
      progress: Math.round(filter.downloadProgress),
      error: filter.error ? filter.error.message : null,
      detector,
      enable,
      disable,
    }),
    [status, filter.downloadProgress, filter.error, detector, enable, disable],
  );

  return <PrivacyModelContext.Provider value={value}>{children}</PrivacyModelContext.Provider>;
}

export function usePrivacyModel(): PrivacyModelState {
  const value = useContext(PrivacyModelContext);
  if (!value) throw new Error('usePrivacyModel must be used inside <PrivacyModelProvider>.');
  return value;
}
