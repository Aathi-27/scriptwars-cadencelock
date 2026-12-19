/* Bundled build of the mission sources. No libraries, no network requests. */

/* ==== assets/js/lib/dom.js ==== */
/** Tiny DOM helpers. No innerHTML anywhere: text goes in as text. */

/** @returns {Element|null} */
const $ = (sel, root = document) => root.querySelector(sel);

/** @returns {Element[]} */
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Create an element.
 * @param {string} tag
 * @param {Record<string, any>} [props] attributes; `class`, `text`, `html` are special-cased
 *   (html only for trusted static markup, never for user input)
 * @param {(Node|string|number|false|null|undefined)[]} [children]
 */
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child === false || child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Event delegation: one listener on a container for many children. */
function on(root, type, selector, handler, options) {
  const listener = (event) => {
    const match = event.target instanceof Element ? event.target.closest(selector) : null;
    if (match && root.contains(match)) handler(event, match);
  };
  root.addEventListener(type, listener, options);
  return () => root.removeEventListener(type, listener, options);
}

function setText(node, value) {
  const next = String(value ?? '');
  if (node && node.textContent !== next) node.textContent = next;
}

function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
}

function show(node, visible = true) {
  if (node) node.hidden = !visible;
}


/* ==== assets/js/lib/a11y.js ==== */
/** Accessibility helpers: focus trap, roving tabindex, live announcements. */

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Trap Tab focus inside a dialog. Returns a release function. */
function trapFocus(container) {
  const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const previouslyFocused = document.activeElement;

  const onKeydown = (event) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(container.querySelectorAll(selector)).filter((node) => node.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  container.addEventListener('keydown', onKeydown);
  const firstFocusable = container.querySelector(selector);
  (firstFocusable ?? container).focus?.();

  return () => {
    container.removeEventListener('keydown', onKeydown);
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
  };
}

/** Arrow-key navigation across a group (tabs, menus, grids). */
function rovingTabIndex(items, { orientation = 'horizontal', onSelect } = {}) {
  const list = Array.from(items);
  const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';

  const focusAt = (index) => {
    const target = list[(index + list.length) % list.length];
    list.forEach((node) => node.setAttribute('tabindex', node === target ? '0' : '-1'));
    target.focus();
    onSelect?.(target);
  };

  const handlers = list.map((node, index) => {
    const handler = (event) => {
      if (event.key === nextKey || event.key === prevKey || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        if (event.key === 'Home') focusAt(0);
        else if (event.key === 'End') focusAt(list.length - 1);
        else focusAt(index + (event.key === nextKey ? 1 : -1));
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect?.(node);
      }
    };
    node.addEventListener('keydown', handler);
    node.setAttribute('tabindex', index === 0 ? '0' : '-1');
    return handler;
  });

  return {
    focusAt,
    destroy() {
      list.forEach((node, i) => node.removeEventListener('keydown', handlers[i]));
    },
  };
}

/** Announce to screen readers without stealing focus. */
function announce(message, { politeness = 'polite' } = {}) {
  let region = document.getElementById('live-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'live-region';
    region.className = 'visually-hidden';
    document.body.append(region);
  }
  region.setAttribute('aria-live', politeness);
  region.textContent = '';
  setTimeout(() => { region.textContent = String(message); }, 30);
}

/** Wire the standard ARIA tabs pattern. */
function initTabs(root) {
  const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls'))).filter(Boolean);

  const activate = (tab) => {
    tabs.forEach((node) => {
      const selected = node === tab;
      node.setAttribute('aria-selected', String(selected));
      node.setAttribute('tabindex', selected ? '0' : '-1');
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== tab.getAttribute('aria-controls');
    });
  };

  const onClick = (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (tab && root.contains(tab)) activate(tab);
  };

  const onKeydown = (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (!tab) return;
    const index = tabs.indexOf(tab);
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    next.focus();
    activate(next);
  };

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);

  if (tabs[0]) activate(tabs[0]);
  return {
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeydown);
    },
  };
}


/* ==== assets/js/lib/storage.js ==== */
/** JSON storage that never throws (private mode, quota, corrupt data). */

const memory = new Map();

function backend(kind) {
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    const probe = '__probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

function createStorage(kind = 'local', prefix = 'sw:') {
  const store = backend(kind);
  return {
    get(key, fallback = null) {
      const full = prefix + key;
      try {
        const raw = store ? store.getItem(full) : memory.get(full);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      const full = prefix + key;
      const raw = JSON.stringify(value);
      try {
        if (store) store.setItem(full, raw);
        else memory.set(full, raw);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      const full = prefix + key;
      try {
        if (store) store.removeItem(full);
        else memory.delete(full);
      } catch { /* ignore */ }
    },
  };
}


/* ==== assets/js/mission.js ==== */
/**
 * CadenceLock (Lite) — keystroke rhythm authenticator.
 *
 * Enroll: type the passphrase three times. Each attempt records the inter-key flight times
 * (performance.now(), never Date.now()) and the three sets are averaged into a profile that
 * lives in localStorage.
 *
 * Unlock: type the passphrase again. Every gap is scored against the profile:
 *   ratio = max(0, 1 - |actual - expected| / tolerance)
 * and the mean ratio becomes the similarity percentage. Above the unlock threshold the door
 * opens; the tolerance slider is the strictness control.
 *
 * Input hygiene: pasting is blocked, event.repeat is ignored, and Backspace pops the last
 * timestamp so the timing array always matches the characters on screen.
 */


const ATTEMPTS_REQUIRED = 3;
const UNLOCK_THRESHOLD = 70;
const DEFAULT_PASSPHRASE = 'script wars 2026';
const STORAGE_KEY = 'cadencelock';
const MAX_BAR_MS = 320;

function mount(root, ctx) {
  const storage = createStorage('local', 'sw:');
  const saved = storage.get(STORAGE_KEY, null);

  let passphrase = saved?.passphrase || DEFAULT_PASSPHRASE;
  let profile = Array.isArray(saved?.profile) ? saved.profile : null;
  let tolerance = Number(saved?.tolerance) || 120;
  let normalized = Boolean(saved?.normalized);
  let mode = profile ? 'verify' : 'enroll';
  let typed = '';
  let times = [];
  let enrollments = [];
  let attempts = [];
  let autoTimer = 0;

  /* ---------------- markup ---------------- */
  const modeEnroll = el('button', { type: 'button', 'aria-pressed': String(mode === 'enroll') }, ['Enroll']);
  const modeVerify = el('button', { type: 'button', 'aria-pressed': String(mode === 'verify') }, ['Unlock']);
  const modeSwitch = el('div', { class: 'mode-switch', role: 'group', 'aria-label': 'Mode' }, [modeEnroll, modeVerify]);

  const typedInput = el('input', {
    class: 'typed-input', id: 'typed', type: 'text', autocomplete: 'off', spellcheck: 'false',
    'aria-describedby': 'typed-help', placeholder: 'Type the passphrase…',
  });

  const pips = el('div', { class: 'pips', 'aria-label': 'Enrollment attempts' },
    Array.from({ length: ATTEMPTS_REQUIRED }, () => el('span', { class: 'pip' })));

  const cadence = el('div', { class: 'cadence', 'aria-label': 'Expected and actual cadence bars' });
  const legend = el('div', { class: 'cadence__legend' }, [
    el('span', { class: 'cadence__key' }, [el('span', { class: 'cadence__swatch', style: 'background:var(--ink-faint)' }), 'expected gap']),
    el('span', { class: 'cadence__key' }, [el('span', { class: 'cadence__swatch', style: 'background:var(--accent)' }), 'your gap']),
    el('span', { class: 'cadence__key' }, [el('span', { class: 'cadence__swatch', style: 'background:var(--ok)' }), 'within tolerance']),
  ]);

  const scoreValue = el('span', { class: 'score-value', text: '—' });
  const verdict = el('span', { class: 'verdict', 'data-state': 'idle', text: 'not checked' });
  const scoreLine = el('div', { class: 'score-line' }, [scoreValue, verdict]);

  const toleranceOut = el('b', { text: `${tolerance} ms` });
  const toleranceInput = el('input', { type: 'range', min: '40', max: '300', step: '10', value: String(tolerance), id: 'tolerance', 'aria-label': 'Tolerance in milliseconds' });

  const normalizedToggle = el('input', { type: 'checkbox', id: 'normalized' });
  normalizedToggle.checked = normalized;

  const passphraseInput = el('input', { class: 'input', id: 'passphrase', type: 'text', value: passphrase, autocomplete: 'off', 'aria-label': 'Passphrase to enroll' });
  const resetBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Reset enrollment']);

  const attemptList = el('ul', { class: 'attempt-list', 'aria-label': 'Recent attempts' });
  const attemptEmpty = el('p', { class: 'muted small', text: 'No attempts yet.' });

  const enrollHint = el('p', { class: 'muted small', id: 'typed-help', text: 'Type the passphrase, then press Enter. Three matching attempts build your rhythm profile.' });
  const verifyHint = el('p', { class: 'muted small', id: 'typed-help', text: 'Type the same passphrase. The score compares your rhythm to the enrolled profile.' });

  const mainPanel = el('section', { class: 'panel', 'aria-labelledby': 'auth-heading' }, [
    el('div', { class: 'panel__bar' }, [
      el('h2', { id: 'auth-heading', text: 'Authenticator' }),
      modeSwitch,
    ]),
    el('div', { class: 'panel__body stack' }, [
      el('div', { class: 'stack stack--tight' }, [typedInput, enrollHint, verifyHint]),
      el('div', { class: 'stack stack--tight' }, [scoreLine]),
      el('div', { class: 'stack stack--tight' }, [cadence, legend]),
    ]),
  ]);

  const sidePanel = el('section', { class: 'panel', 'aria-labelledby': 'profile-heading' }, [
    el('div', { class: 'panel__bar' }, [el('h2', { id: 'profile-heading', text: 'Profile' })]),
    el('div', { class: 'panel__body stack' }, [
      el('div', { class: 'cluster' }, [el('span', { class: 'muted small', text: 'Enrollment' }), pips]),
      el('div', { class: 'slider-row' }, [
        el('label', { for: 'tolerance', class: 'muted small' }, [el('span', { text: 'Tolerance ' }), toleranceOut]),
        toleranceInput,
      ]),
      el('label', { class: 'cluster small', for: 'normalized' }, [normalizedToggle, el('span', { text: 'Normalized rhythm mode' })]),
      el('div', { class: 'stack stack--tight' }, [
        el('label', { for: 'passphrase', class: 'muted small', text: 'Passphrase' }),
        passphraseInput,
        resetBtn,
      ]),
    ]),
  ]);

  const historyPanel = el('section', { class: 'panel', 'aria-labelledby': 'history-heading' }, [
    el('div', { class: 'panel__bar' }, [el('h2', { id: 'history-heading', text: 'Attempt history' })]),
    el('div', { class: 'panel__body stack' }, [attemptEmpty, attemptList]),
  ]);

  root.append(el('div', { class: 'auth-grid' }, [mainPanel, el('div', { class: 'stack' }, [sidePanel, historyPanel])]));

  /* ---------------- helpers ---------------- */
  const intervals = (stamps) => {
    const gaps = [];
    for (let i = 1; i < stamps.length; i += 1) gaps.push(Math.round(stamps[i] - stamps[i - 1]));
    return gaps;
  };

  const mean = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

  const save = () => {
    storage.set(STORAGE_KEY, { passphrase, profile, tolerance, normalized });
  };

  const setMode = (next) => {
    mode = next;
    modeEnroll.setAttribute('aria-pressed', String(next === 'enroll'));
    modeVerify.setAttribute('aria-pressed', String(next === 'verify'));
    enrollHint.hidden = next !== 'enroll';
    verifyHint.hidden = next !== 'verify';
    resetTyping();
    render();
  };

  const resetTyping = () => {
    clearTimeout(autoTimer);
    typed = '';
    times = [];
    typedInput.value = '';
    scoreValue.textContent = '—';
    verdict.dataset.state = 'idle';
    verdict.textContent = 'not checked';
    renderCadence([], []);
  };

  const renderCadence = (expected, actual) => {
    const max = Math.max(MAX_BAR_MS, ...expected, ...actual, 1);
    const columns = Math.max(expected.length, actual.length);
    const nodes = [];
    for (let i = 0; i < columns; i += 1) {
      const e = expected[i] ?? 0;
      const a = actual[i] ?? 0;
      const ok = expected.length && actual.length ? Math.abs(a - e) <= tolerance : null;
      nodes.push(el('div', { class: 'cadence__col', 'data-state': ok === null ? '' : ok ? 'ok' : 'bad', title: `gap ${i + 1}: expected ${e || '—'} ms, actual ${a || '—'} ms` }, [
        el('div', { class: 'cadence__bar cadence__bar--expected', style: `height:${Math.round((e / max) * 120)}px` }),
        el('div', { class: 'cadence__bar cadence__bar--actual', style: `height:${Math.round((a / max) * 120)}px` }),
      ]));
    }
    cadence.replaceChildren(...nodes);
  };

  const renderHistory = () => {
    attemptEmpty.hidden = attempts.length > 0;
    attemptList.replaceChildren(
      ...attempts.slice(0, 5).map((attempt) =>
        el('li', { 'data-ok': String(attempt.ok) }, [
          el('span', { text: attempt.at }),
          el('span', { text: `${attempt.score.toFixed(0)}% · ${attempt.mode}` }),
          el('span', { text: attempt.ok ? 'granted' : 'denied' }),
        ]),
      ),
    );
  };

  const render = () => {
    pips.replaceChildren(
      ...Array.from({ length: ATTEMPTS_REQUIRED }, (_, i) =>
        el('span', { class: 'pip', 'data-done': String(Boolean(profile) || i < enrollments.length) }),
      ),
    );
    typedInput.readOnly = false;
    typedInput.setAttribute('aria-label', mode === 'enroll' ? 'Enroll: type the passphrase' : 'Unlock: type the passphrase');
    renderHistory();
  };

  /* ---------------- scoring ---------------- */
  const scoreAgainstProfile = (actual) => {
    if (!profile || !actual.length) return 0;
    const n = Math.min(profile.length, actual.length);
    const meanActual = mean(actual);
    const meanProfile = mean(profile);
    let total = 0;
    for (let i = 0; i < n; i += 1) {
      if (normalized) {
        const a = actual[i] / (meanActual || 1);
        const e = profile[i] / (meanProfile || 1);
        const tol = tolerance / (meanProfile || 1) / 1000;
        total += Math.max(0, 1 - Math.abs(a - e) / Math.max(tol, 0.001));
      } else {
        total += Math.max(0, 1 - Math.abs(actual[i] - profile[i]) / tolerance);
      }
    }
    return (total / n) * 100;
  };

  /* ---------------- attempts ---------------- */
  const submitAttempt = () => {
    const text = typed;
    const gaps = intervals(times);
    if (text !== passphrase) {
      ctx?.toast?.('That does not match the passphrase');
      ctx?.announce?.('Attempt discarded: the text does not match the passphrase.');
      resetTyping();
      return;
    }
    if (gaps.length < 2) {
      ctx?.toast?.('Too short to read a rhythm');
      return;
    }

    if (mode === 'enroll') {
      enrollments.push(gaps);
      ctx?.announce?.(`Enrollment attempt ${enrollments.length} of ${ATTEMPTS_REQUIRED} recorded.`);
      if (enrollments.length >= ATTEMPTS_REQUIRED) {
        const length = Math.min(...enrollments.map((g) => g.length));
        profile = Array.from({ length }, (_, i) => Math.round(mean(enrollments.map((g) => g[i]))));
        save();
        ctx?.toast?.('Rhythm profile saved');
        ctx?.announce?.('Enrollment complete. Unlock mode is ready.');
        setMode('verify');
      }
      resetTyping();
      render();
      return;
    }

    const score = scoreAgainstProfile(gaps);
    const ok = score >= UNLOCK_THRESHOLD;
    attempts = [{
      at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
      score,
      ok,
      mode: normalized ? 'normalized' : 'strict',
    }, ...attempts].slice(0, 5);
    scoreValue.textContent = `${score.toFixed(0)}%`;
    verdict.dataset.state = ok ? 'granted' : 'denied';
    verdict.textContent = ok ? 'UNLOCKED' : 'DENIED';
    renderCadence(profile, gaps);
    renderHistory();
    ctx?.announce?.(ok ? `Unlocked with ${score.toFixed(0)} percent similarity.` : `Denied. ${score.toFixed(0)} percent similarity.`);
    times = [];
    typed = '';
    typedInput.value = '';
  };

  const maybeAutoSubmit = () => {
    if (typed.length === passphrase.length && typed === passphrase) {
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => {
        if (typed === passphrase) submitAttempt();
      }, 220);
    }
  };

  /* ---------------- typing capture ---------------- */
  typedInput.addEventListener('keydown', (event) => {
    if (event.repeat) return;                    /* held keys never add a timestamp */
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === 'Enter') {
      event.preventDefault();
      submitAttempt();
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (!typed.length) return;
      typed = typed.slice(0, -1);
      times.pop();                               /* keep timestamps aligned with the text */
      typedInput.value = typed;
      renderCadence(profile ?? [], intervals(times));
      return;
    }
    if (event.key.length !== 1) return;          /* Shift, arrows and the like are not characters */

    event.preventDefault();
    if (typed.length >= passphrase.length) return;
    typed += event.key;
    times.push(performance.now());               /* high-resolution clock, not Date.now() */
    typedInput.value = typed;
    renderCadence(profile ?? [], intervals(times));
    maybeAutoSubmit();
  });

  typedInput.addEventListener('paste', (event) => {
    event.preventDefault();
    ctx?.toast?.('Pasting is blocked');
    ctx?.announce?.('Paste blocked. Type the passphrase.');
  });

  typedInput.addEventListener('drop', (event) => {
    event.preventDefault();
    ctx?.toast?.('Dropping text is blocked');
  });

  modeEnroll.addEventListener('click', () => { enrollments = []; setMode('enroll'); });
  modeVerify.addEventListener('click', () => {
    if (!profile) { ctx?.toast?.('Enroll first'); return; }
    setMode('verify');
  });

  toleranceInput.addEventListener('input', () => {
    tolerance = Number(toleranceInput.value);
    setText(toleranceOut, `${tolerance} ms`);
    save();
  });

  normalizedToggle.addEventListener('change', () => {
    normalized = normalizedToggle.checked;
    save();
    ctx?.announce?.(normalized ? 'Normalized rhythm mode on' : 'Strict millisecond mode on');
  });

  passphraseInput.addEventListener('change', () => {
    const next = passphraseInput.value.trim() || DEFAULT_PASSPHRASE;
    passphrase = next;
    profile = null;
    enrollments = [];
    save();
    setMode('enroll');
    ctx?.toast?.('Passphrase changed — enroll again');
  });

  resetBtn.addEventListener('click', () => {
    profile = null;
    enrollments = [];
    attempts = [];
    save();
    setMode('enroll');
    ctx?.toast?.('Enrollment reset');
  });

  render();
  setMode(mode);

  return {
    destroy() {
      clearTimeout(autoTimer);
      root.replaceChildren();
    },
  };
}


/* ==== assets/js/main.js ==== */
/**
 * Boot file. Keep mission logic out of here: write it in mission.js.
 * This file owns the error banner, the theme switch, toasts and the live region.
 */




const storage = createStorage('local', 'sw:');

/* ---------- error banner: any uncaught error becomes visible, not just console noise ---------- */
const errorBox = document.getElementById('app-error');

function showError(message) {
  if (!errorBox) return;
  errorBox.hidden = false;
  errorBox.textContent = `Runtime error: ${message}`;
}

window.addEventListener('error', (event) => {
  // Browsers emit a benign "ResizeObserver loop" event when a resize handler changes layout.
  // It is not an application error, so keep it out of the banner and the console.
  if (String(event.message || '').includes('ResizeObserver loop')) {
    event.preventDefault();
    return;
  }
  showError(event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  showError(event.reason?.message ?? String(event.reason));
});

/* ---------- theme ---------- */
const THEMES = ['auto', 'light', 'dark', 'brutal'];
const themeToggle = document.getElementById('theme-toggle');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  storage.set('theme', theme);
  if (themeToggle) themeToggle.setAttribute('aria-label', `Theme: ${theme}. Switch theme`);
  announce(`Theme ${theme}`);
}

applyTheme(storage.get('theme', 'auto'));

themeToggle?.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme || 'auto';
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  applyTheme(next);
});

/* ---------- toasts ---------- */
let toastHost = document.querySelector('.toast-host');
if (!toastHost) {
  toastHost = el('div', { class: 'toast-host', 'aria-live': 'off' });
  document.body.append(toastHost);
}

function toast(message, { timeout = 2200 } = {}) {
  const node = el('div', { class: 'toast', role: 'status', text: message });
  toastHost.append(node);
  setTimeout(() => node.remove(), timeout);
}

/* ---------- mount the mission ---------- */
const target = document.querySelector('[data-mission-root]');
if (target) {
  const app = mount(target, { toast, announce, storage });
  // Handy while debugging in the console; remove before submitting if you prefer.
  window.__mission = app;
}
