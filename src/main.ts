import './styles.css';
import { getDeviceAvailability, downloadDeviceModel, type DeviceAvailability } from './ai/device-model.ts';
import { isCloudConfigured } from './ai/firebase.ts';
import { detectWithDeviceModel, explainLetter, readLetter, SendGateError, type ExplainRoute } from './ai/pipeline.ts';
import type { OcrEngine } from './ai/ocr.ts';
import { daysUntil, extractDeadlines, isGroundedDate } from './core/deadlines.ts';
import { HIGH_RISK_KINDS } from './core/detectors.ts';
import { buildCloudPrompt, OUTPUT_LANGUAGES } from './core/explanation.ts';
import { buildIcs, type CalendarEvent } from './core/ics.ts';
import { PrivacyLedger } from './core/ledger.ts';
import { redact, residualHighRisk, spanKey } from './core/redactor.ts';
import type { DeadlineCandidate, Detection, LetterExplanation, RedactionResult } from './core/types.ts';
import { SAMPLE_LETTERS } from './samples/letters.ts';
import { append, byId, download, h, replaceChildren } from './ui/dom.ts';
import { KIND_LABEL, ROUTE_LABEL, SOURCE_LABEL } from './ui/labels.ts';

/* ------------------------------------------------------------------ state */

interface State {
  text: string;
  modelDetections: Detection[];
  customTerms: string[];
  keep: Set<string>;
  redaction: (RedactionResult & { detections: Detection[] }) | null;
  deadlines: DeadlineCandidate[];
  device: DeviceAvailability;
  busy: boolean;
}

const state: State = {
  text: '',
  modelDetections: [],
  customTerms: [],
  keep: new Set(),
  redaction: null,
  deadlines: [],
  device: 'unsupported',
  busy: false,
};

const ledger = new PrivacyLedger();
const RTL_LANGUAGES = new Set(['ar', 'fa']);
const LANGUAGE_KEY = 'briefsafe.language';

/* -------------------------------------------------------------- elements */

const el = {
  fileInput: byId<HTMLInputElement>('file-input'),
  dropzone: byId<HTMLLabelElement>('dropzone'),
  ocrEngine: byId<HTMLSelectElement>('ocr-engine'),
  ocrProgress: byId<HTMLProgressElement>('ocr-progress'),
  pasteInput: byId<HTMLTextAreaElement>('paste-input'),
  usePaste: byId<HTMLButtonElement>('btn-use-paste'),
  samples: byId('sample-buttons'),
  stepReview: byId('step-review'),
  reviewSummary: byId('review-summary'),
  letterPreview: byId('letter-preview'),
  detectionList: byId('detection-list'),
  customForm: byId<HTMLFormElement>('custom-term-form'),
  customTerm: byId<HTMLInputElement>('custom-term'),
  stepExplain: byId('step-explain'),
  language: byId<HTMLSelectElement>('language'),
  forceOffline: byId<HTMLInputElement>('force-offline'),
  payloadPreview: byId('payload-preview'),
  gate: byId('gate-message'),
  explain: byId<HTMLButtonElement>('btn-explain'),
  stepResult: byId('step-result'),
  result: byId('result'),
  error: byId('error'),
  ledgerTotal: byId('ledger-total'),
  ledgerList: byId('ledger-list'),
  exportLedger: byId<HTMLButtonElement>('btn-export-ledger'),
  reset: byId<HTMLButtonElement>('btn-reset'),
  deviceStatus: byId('status-device'),
  deviceDot: byId('status-device-dot'),
  downloadModel: byId<HTMLButtonElement>('btn-download-model'),
  networkStatus: byId('status-network'),
  networkDot: byId('status-network-dot'),
  cloudStatus: byId('status-cloud'),
  cloudDot: byId('status-cloud-dot'),
};

/* ---------------------------------------------------------------- helpers */

function showError(message: string | null): void {
  el.error.hidden = message === null;
  el.error.textContent = message ?? '';
}

function errorMessage(err: unknown): string {
  if (err instanceof SendGateError) {
    return `${err.message} Nothing was sent. Make sure these items are redacted: ${err.residual.map((d) => KIND_LABEL[d.kind]).join(', ')}.`;
  }
  const text = err instanceof Error ? err.message : String(err);
  if (/app.?check/i.test(text)) return 'The cloud request was rejected by App Check. See "Firebase setup" in the README.';
  if (/on-device|LanguageModel|not available/i.test(text)) return `On-device AI is not available: ${text}`;
  return text;
}

function setBusy(busy: boolean, label?: string): void {
  state.busy = busy;
  document.body.toggleAttribute('aria-busy', busy);
  el.explain.disabled = busy || !canExplain();
  if (label) el.explain.textContent = label;
  else updateExplainButton();
}

function setDot(dot: HTMLElement, tone: 'ok' | 'warn' | 'off'): void {
  dot.dataset.tone = tone;
}

function currentLanguage(): string {
  return el.language.value || 'en';
}

function isOffline(): boolean {
  return el.forceOffline.checked || !navigator.onLine;
}

function canExplain(): boolean {
  if (!state.redaction || !isCloudConfigured()) return false;
  if (residualHighRisk(state.redaction.redactedText).length > 0) return false;
  if (isOffline() && state.device !== 'available') return false;
  return true;
}

/* ------------------------------------------------------------------ status */

async function refreshDeviceStatus(): Promise<void> {
  state.device = await getDeviceAvailability();
  const text: Record<DeviceAvailability, string> = {
    available: 'On-device AI: ready',
    downloadable: 'On-device AI: not downloaded',
    downloading: 'On-device AI: downloading…',
    unavailable: 'On-device AI: not available on this device',
    unsupported: 'On-device AI: needs Chrome 139+ (desktop)',
  };
  el.deviceStatus.textContent = text[state.device];
  setDot(el.deviceDot, state.device === 'available' ? 'ok' : state.device === 'downloadable' || state.device === 'downloading' ? 'warn' : 'off');
  el.downloadModel.hidden = state.device !== 'downloadable';
  updateExplainButton();
}

function refreshNetworkStatus(): void {
  const offline = isOffline();
  el.networkStatus.textContent = el.forceOffline.checked ? 'Network: offline (simulated)' : offline ? 'Network: offline' : 'Network: online';
  setDot(el.networkDot, offline ? 'warn' : 'ok');
  updateExplainButton();
}

function refreshCloudStatus(): void {
  const ok = isCloudConfigured();
  el.cloudStatus.textContent = ok ? 'Cloud AI: configured' : 'Cloud AI: not configured (local mode)';
  setDot(el.cloudDot, ok ? 'ok' : 'off');
}

/* ------------------------------------------------------------------ input */

async function loadText(text: string): Promise<void> {
  const clean = text.trim();
  if (!clean) {
    showError('No text found. Try a sharper photo or paste the text.');
    return;
  }
  showError(null);
  Object.assign(state, { text: clean, modelDetections: [], customTerms: [], keep: new Set<string>(), redaction: null });
  state.deadlines = extractDeadlines(clean);
  el.stepResult.hidden = true;

  recompute();
  await ledger.record({ step: 'Redact (rules)', route: 'local', note: `${state.redaction?.applied.length ?? 0} span(s) found by rules.` });

  if (state.device === 'available' && isCloudConfigured()) {
    el.reviewSummary.textContent = 'Checking for names with on-device AI…';
    try {
      state.modelDetections = await detectWithDeviceModel(clean, ledger);
      recompute();
    } catch (err) {
      el.reviewSummary.textContent = `On-device name check skipped (${errorMessage(err)}). Rules are still applied.`;
      return;
    }
  }
}

async function handleFile(file: File): Promise<void> {
  showError(null);
  el.ocrProgress.hidden = false;
  el.ocrProgress.value = 0;
  try {
    const engine = el.ocrEngine.value as OcrEngine;
    const text = await readLetter(file, engine, ledger, (f) => {
      el.ocrProgress.value = f;
    });
    el.pasteInput.value = text;
    await loadText(text);
  } catch (err) {
    showError(`Could not read the image: ${errorMessage(err)}`);
  } finally {
    el.ocrProgress.hidden = true;
    el.fileInput.value = '';
  }
}

/* ----------------------------------------------------------------- review */

function recompute(): void {
  state.redaction = redact(state.text, {
    modelDetections: state.modelDetections,
    customTerms: state.customTerms,
    keep: state.keep,
  });
  renderReview();
  renderExplainStep();
}

function renderReview(): void {
  const r = state.redaction;
  if (!r) return;
  el.stepReview.hidden = false;

  // Preview: original text with redacted spans highlighted. Built from text
  // nodes only, so letter content can never inject markup.
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const span of r.applied) {
    append(fragment, state.text.slice(cursor, span.start));
    append(fragment, h('mark', { class: 'redacted', title: `${KIND_LABEL[span.kind]} → ${span.placeholder}` }, state.text.slice(span.start, span.end)));
    cursor = span.end;
  }
  append(fragment, state.text.slice(cursor));
  el.letterPreview.replaceChildren(fragment);

  // One row per placeholder, plus rows for spans the user chose to keep.
  const allSpans = redact(state.text, { modelDetections: state.modelDetections, customTerms: state.customTerms }).detections;
  const groups = new Map<string, { kind: Detection['kind']; text: string; sources: Set<string>; spans: Detection[] }>();
  for (const d of allSpans) {
    const key = `${d.kind}:${d.text.toLowerCase()}`;
    const group = groups.get(key) ?? { kind: d.kind, text: d.text, sources: new Set<string>(), spans: [] };
    group.sources.add(SOURCE_LABEL[d.source]);
    group.spans.push(d);
    groups.set(key, group);
  }

  const rows = [...groups.values()].map((g) => {
    const locked = HIGH_RISK_KINDS.has(g.kind);
    const redacted = locked || g.spans.some((s) => !state.keep.has(spanKey(s)));
    const checkbox = h('input', {
      type: 'checkbox',
      checked: redacted,
      disabled: locked,
      'aria-label': `Hide ${KIND_LABEL[g.kind]} ${g.text}`,
      onChange: (event: Event) => {
        const hide = (event.target as HTMLInputElement).checked;
        for (const s of g.spans) {
          if (hide) state.keep.delete(spanKey(s));
          else state.keep.add(spanKey(s));
        }
        recompute();
      },
    });
    return h(
      'li',
      { class: redacted ? 'is-redacted' : 'is-kept' },
      h('label', {}, checkbox, h('span', { class: 'value' }, g.text)),
      h('span', { class: 'kind' }, KIND_LABEL[g.kind]),
      h('span', { class: 'source' }, [...g.sources].join(' + ')),
      g.spans.length > 1 ? h('span', { class: 'count' }, `×${g.spans.length}`) : null,
    );
  });
  replaceChildren(el.detectionList, ...(rows.length ? rows : [h('li', { class: 'muted' }, 'Nothing detected. Add terms below if needed.')]));

  const fromModel = state.modelDetections.length;
  el.reviewSummary.textContent =
    `${Object.keys(r.mapping).length} item(s) will be replaced before anything leaves this device` +
    (fromModel ? ` (${fromModel} found by on-device AI).` : '.');
}

/* ---------------------------------------------------------------- explain */

function updateExplainButton(): void {
  if (state.busy) return;
  const offline = isOffline();
  el.explain.textContent = offline ? 'Explain on this device (offline)' : 'Send redacted text to Gemini';
  el.explain.disabled = !canExplain();
}

function renderExplainStep(): void {
  const r = state.redaction;
  if (!r) return;
  el.stepExplain.hidden = false;
  const today = new Date().toISOString().slice(0, 10);
  el.payloadPreview.textContent = buildCloudPrompt(r.redactedText, currentLanguage(), today);

  const residual = residualHighRisk(r.redactedText);
  if (!isCloudConfigured()) {
    el.gate.textContent = 'Cloud AI is not configured, so BriefSafe runs in local mode. Redaction and deadline detection still work. See the README to connect Firebase.';
    el.gate.dataset.tone = 'warn';
  } else if (residual.length > 0) {
    el.gate.textContent = `Send blocked: ${residual.length} high-risk item(s) are still visible.`;
    el.gate.dataset.tone = 'error';
  } else if (isOffline() && state.device !== 'available') {
    el.gate.textContent = 'You are offline and on-device AI is not ready, so the letter cannot be explained right now.';
    el.gate.dataset.tone = 'warn';
  } else {
    el.gate.textContent = isOffline()
      ? 'Offline: a short explanation will be generated on this device. Nothing is sent.'
      : `Send gate passed: no IBANs, IDs, phone numbers, e-mails or birth dates in the payload (${r.redactedText.length} characters).`;
    el.gate.dataset.tone = 'ok';
  }
  updateExplainButton();
}

async function runExplain(): Promise<void> {
  if (!state.redaction || state.busy) return;
  showError(null);
  setBusy(true, isOffline() ? 'Explaining on this device…' : 'Asking Gemini…');
  try {
    const { route, explanation } = await explainLetter(state.redaction, currentLanguage(), ledger, { forceOffline: el.forceOffline.checked });
    renderResult(explanation, route);
  } catch (err) {
    showError(errorMessage(err));
  } finally {
    setBusy(false);
  }
}

/* ----------------------------------------------------------------- result */

function urgencyLabel(u: LetterExplanation['urgency']): string {
  return u === 'high' ? 'Act soon' : u === 'medium' ? 'Action needed' : 'For your information';
}

function countdown(date: string): string {
  const days = daysUntil(date);
  if (days < 0) return `${-days} day(s) ago`;
  if (days === 0) return 'today';
  return `in ${days} day(s)`;
}

function renderResult(e: LetterExplanation, route: ExplainRoute): void {
  el.stepResult.hidden = false;
  el.result.setAttribute('dir', RTL_LANGUAGES.has(currentLanguage()) && route === 'cloud' ? 'rtl' : 'ltr');

  const events: CalendarEvent[] = [];
  const deadlineRows = e.deadlines
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const grounded = isGroundedDate(d.date, state.text, state.deadlines);
      events.push({ date: d.date, title: d.description || 'Deadline', description: `${d.consequence}\n\nFrom BriefSafe. Check the original letter.` });
      return h(
        'li',
        { class: grounded ? 'deadline grounded' : 'deadline inferred' },
        h('div', { class: 'deadline-date' }, h('strong', {}, d.date), h('span', {}, countdown(d.date))),
        h('div', {}, h('p', {}, d.description), d.consequence ? h('p', { class: 'muted small' }, `If missed: ${d.consequence}`) : null),
        h('span', { class: 'badge' }, grounded ? 'Found in letter' : 'Inferred by AI, check it'),
      );
    });

  // Dates our parser found that the model did not mention.
  const mentioned = new Set(e.deadlines.map((d) => d.date));
  const extra = state.deadlines.filter((c) => !mentioned.has(c.date));
  for (const c of extra) {
    events.push({ date: c.date, title: 'Possible deadline', description: c.evidence });
    deadlineRows.push(
      h(
        'li',
        { class: 'deadline grounded' },
        h('div', { class: 'deadline-date' }, h('strong', {}, c.date), h('span', {}, countdown(c.date))),
        h('div', {}, h('p', {}, c.evidence), c.basis ? h('p', { class: 'muted small' }, `Counted from the letter date ${c.basis}. The legal start may be the delivery date.`) : null),
        h('span', { class: 'badge' }, 'Found in letter'),
      ),
    );
  }

  replaceChildren(
    el.result,
    h('div', { class: `urgency urgency-${e.urgency}` }, urgencyLabel(e.urgency)),
    h('p', { class: 'meta' }, `${e.sender} · ${e.documentType}`),
    h('p', { class: 'summary' }, e.summary),
    deadlineRows.length
      ? h(
          'section',
          {},
          h('h3', {}, 'Deadlines'),
          h('ul', { class: 'deadlines' }, ...deadlineRows),
          h('button', { type: 'button', class: 'secondary', onClick: () => download('briefsafe-deadlines.ics', buildIcs(events), 'text/calendar') }, 'Add to calendar (.ics)'),
        )
      : null,
    e.actions.length
      ? h(
          'section',
          {},
          h('h3', {}, 'What to do'),
          h(
            'ol',
            { class: 'actions' },
            ...e.actions.map((a) =>
              h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), h('strong', {}, a.title)), h('p', {}, a.detail), a.dueDate ? h('p', { class: 'muted small' }, `By ${a.dueDate}`) : null),
            ),
          ),
        )
      : null,
    e.amounts.length
      ? h('section', {}, h('h3', {}, 'Amounts'), h('ul', { class: 'plain' }, ...e.amounts.map((a) => h('li', {}, h('strong', {}, a.amount), ` – ${a.purpose}`))))
      : null,
    e.glossary.length
      ? h('section', {}, h('h3', {}, 'Official terms'), h('dl', { class: 'glossary' }, ...e.glossary.flatMap((g) => [h('dt', { lang: 'de' }, g.term), h('dd', {}, g.explanation)])))
      : null,
    e.caveats.length ? h('section', {}, h('h3', {}, 'Please note'), h('ul', { class: 'plain caveats' }, ...e.caveats.map((c) => h('li', {}, c)))) : null,
    h(
      'p',
      { class: 'muted small route-note' },
      route === 'cloud'
        ? 'Explained by Gemini in the cloud from the redacted text. Your personal data was put back in on this device.'
        : 'Explained by Gemini Nano on this device. Nothing was sent.',
    ),
  );
  el.stepResult.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ----------------------------------------------------------------- ledger */

ledger.subscribe((entries) => {
  const sent = ledger.totalCharsSent;
  el.ledgerTotal.textContent = sent === 0 ? 'Nothing has left this device.' : `${sent.toLocaleString()} characters of redacted text sent to the cloud.`;
  el.ledgerTotal.dataset.tone = sent === 0 ? 'ok' : 'info';
  replaceChildren(
    el.ledgerList,
    ...entries
      .slice()
      .reverse()
      .map((e) =>
        h(
          'li',
          { class: `route-${e.route}` },
          h('div', { class: 'ledger-head' }, h('span', { class: 'route' }, ROUTE_LABEL[e.route]), h('strong', {}, e.step), h('time', { datetime: e.at }, new Date(e.at).toLocaleTimeString())),
          e.model ? h('p', { class: 'small' }, e.model) : null,
          e.note ? h('p', { class: 'small muted' }, e.note) : null,
          e.route === 'cloud'
            ? h(
                'details',
                {},
                h('summary', {}, `${e.charsSentOffDevice.toLocaleString()} chars sent · SHA-256 ${e.payloadSha256?.slice(0, 12) ?? ''}…`),
                h('pre', { class: 'payload' }, e.payloadPreview ?? ''),
              )
            : h('p', { class: 'small ok' }, '0 characters left the device'),
        ),
      ),
  );
});

/* ----------------------------------------------------------------- wiring */

function init(): void {
  for (const sample of SAMPLE_LETTERS) {
    el.samples.appendChild(
      h('button', { type: 'button', class: 'chip', onClick: () => { el.pasteInput.value = sample.text; void loadText(sample.text); } }, sample.title),
    );
  }

  let saved = 'en';
  try {
    saved = localStorage.getItem(LANGUAGE_KEY) ?? 'en';
  } catch {
    // Storage can be unavailable (private mode, embedded contexts); default is fine.
  }
  for (const lang of OUTPUT_LANGUAGES) {
    el.language.appendChild(h('option', { value: lang.code, selected: lang.code === saved }, lang.label));
  }
  el.language.addEventListener('change', () => {
    try {
      localStorage.setItem(LANGUAGE_KEY, el.language.value);
    } catch {
      // ignore
    }
    renderExplainStep();
  });

  el.fileInput.addEventListener('change', () => {
    const file = el.fileInput.files?.[0];
    if (file) void handleFile(file);
  });
  el.dropzone.addEventListener('dragover', (event) => {
    event.preventDefault();
    el.dropzone.classList.add('dragging');
  });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('dragging'));
  el.dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    el.dropzone.classList.remove('dragging');
    const file = event.dataTransfer?.files[0];
    if (file) void handleFile(file);
  });

  el.usePaste.addEventListener('click', () => void loadText(el.pasteInput.value));
  el.customForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const term = el.customTerm.value.trim();
    if (term.length < 2) return;
    state.customTerms.push(term);
    el.customTerm.value = '';
    recompute();
  });

  el.forceOffline.addEventListener('change', () => {
    refreshNetworkStatus();
    renderExplainStep();
  });
  window.addEventListener('online', () => { refreshNetworkStatus(); renderExplainStep(); });
  window.addEventListener('offline', () => { refreshNetworkStatus(); renderExplainStep(); });

  el.explain.addEventListener('click', () => void runExplain());
  el.exportLedger.addEventListener('click', () => download('briefsafe-privacy-ledger.json', ledger.toJson(), 'application/json'));
  el.reset.addEventListener('click', () => {
    Object.assign(state, { text: '', modelDetections: [], customTerms: [], keep: new Set<string>(), redaction: null, deadlines: [] });
    el.pasteInput.value = '';
    el.stepReview.hidden = true;
    el.stepExplain.hidden = true;
    el.stepResult.hidden = true;
    ledger.clear();
    showError(null);
  });

  el.downloadModel.addEventListener('click', async () => {
    el.downloadModel.disabled = true;
    try {
      await downloadDeviceModel((f) => {
        el.deviceStatus.textContent = `On-device AI: downloading ${Math.round(f * 100)}%`;
      });
    } catch (err) {
      showError(errorMessage(err));
    } finally {
      el.downloadModel.disabled = false;
      await refreshDeviceStatus();
    }
  });

  refreshCloudStatus();
  refreshNetworkStatus();
  void refreshDeviceStatus();
}

init();
