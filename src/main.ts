import './style.css';
import { runAll, type RunOptions } from './bench.ts';
import { mountKdfArenaChallenge } from './student-challenge.ts';
import { renderRecordWorkshop, wireRecordWorkshop } from './record-design-ui.ts';
import {
  renderResults,
  renderPlaceholder,
  renderRunning,
  wireMemChartToggle,
  wireAttackerRig,
} from './ui.ts';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main id="main">
  <!-- Skip link and title header live inside <main>: the shared crypto-lab
       topbar is the page's single banner landmark, so the page header must not
       be a second banner, and all content (skip link included) must sit inside
       a landmark (axe landmark-no-duplicate-banner / region). -->
  <a class="skip-link" href="#results">Skip to results</a>
  <header class="cl-hero">
    <div class="cl-hero-main">
      <h1 class="cl-hero-title">KDF Arena</h1>
      <p class="cl-hero-sub">KDFs · compute- vs memory-hardness</p>
      <p class="cl-hero-desc">Races PBKDF2, scrypt, Argon2id, and HKDF on the same password so you can time each derivation and watch compute-hard, memory-hard, and extract-and-expand designs behave differently.</p>
    </div>
    <aside class="cl-hero-why" aria-label="Why it matters">
      <span class="cl-hero-why-label">WHY IT MATTERS</span>
      <p class="cl-hero-why-text">Password storage needs both a suitable KDF and a sound record design. Memory-hard scrypt and Argon2id make full evaluations costly, but a leaked password or cheap hash can let an attacker bypass that work. HKDF has no password slow-down knob.</p>
    </aside>
  </header>
  <nav class="exhibit-strip" aria-label="Exhibits">
    <ol role="list">
      <li><a class="exhibit-strip-item" href="#intro"><span class="exhibit-strip-num" aria-hidden="true">01</span> What this demo teaches</a></li>
      <li><a class="exhibit-strip-item" href="#bench-form"><span class="exhibit-strip-num" aria-hidden="true">02</span> Four-KDF benchmark</a></li>
      <li><a class="exhibit-strip-item" href="#results"><span class="exhibit-strip-num" aria-hidden="true">03</span> Benchmark results</a></li>
      <li><a class="exhibit-strip-item" href="#record-design"><span class="exhibit-strip-num" aria-hidden="true">04</span> Record-design exercise</a></li>
      <li><a class="exhibit-strip-item" href="#challenge"><span class="exhibit-strip-num" aria-hidden="true">05</span> Challenge</a></li>
    </ol>
  </nav>
  <section class="intro" id="intro" aria-label="What this demo teaches">
    <p class="intro-lead">
      A <dfn>key derivation function (KDF)</dfn> turns a password (or other secret)
      into cryptographic key material. This arena races four of them so you can
      <em>feel</em> the core tension in password hashing: making each guess
      expensive for an attacker without making login painful for the user.
    </p>
    <p>
      There are two ways to make a guess expensive.
      <strong>PBKDF2</strong> is <dfn>compute-hard</dfn> — it just repeats a hash
      hundreds of thousands of times, which a GPU parallelises cheaply.
      <strong>scrypt</strong> and <strong>Argon2id</strong> are
      <dfn>memory-hard</dfn> — full evaluations fill and revisit a large block of RAM,
      making parallel evaluation costly. The rig below models that full working set;
      it does not model time–memory trade-offs or shortcuts exposed by a stored record.
      <strong>HKDF</strong> is the odd one out: it is deliberately included as the
      <em>wrong tool</em>. It is fast by design because it expands
      <em>already-strong</em> key material and was never meant to slow down a
      password guesser — watch it finish in microseconds and offer zero
      resistance.
    </p>
    <p>Then <a href="#record-design">compare three stored record designs</a> to see
      why expensive creation alone does not guarantee costly password recovery.</p>
    <details class="glossary" id="glossary">
      <summary>Jargon glossary — tap any term</summary>
      <dl class="glossary-list">
        <dt>extract-and-expand</dt>
        <dd>HKDF's two-step design: first <em>extract</em> a uniform key from
          messy input entropy, then <em>expand</em> it to as many output bytes as
          you need. Great for splitting one strong secret into many keys; useless
          as a password slow-down (there is no cost knob).</dd>
        <dt>iterations (compute-hardness)</dt>
        <dd>How many times PBKDF2 repeats its inner hash. More iterations = more
          CPU per guess, for defender and attacker alike. The only lever PBKDF2
          has.</dd>
        <dt>memory-hardness</dt>
        <dd>Evaluation requires substantial memory work. Using less memory can incur
          extra computation; the trade-off depends on the construction and attack model.
          The rig models full evaluations with their nominal working set, not every attack.</dd>
        <dt>lanes / parallelism (p)</dt>
        <dd>Argon2id uses p synchronized lanes. In scrypt, p sets the number of independent ROMix inputs. These settings describe the algorithm. They do not count browser threads.</dd>
        <dt>KiB</dt>
        <dd>Kibibyte = 1024 bytes (binary), distinct from a kB = 1000 bytes.
          Argon2id's memory parameter is counted in KiB; 65,536 KiB = 64 MiB.</dd>
      </dl>
    </details>
  </section>
  <form class="controls" id="bench-form">
    <div class="control-group">
      <label for="password-input">Password</label>
      <input id="password-input" type="text" autocomplete="off" autocapitalize="off"
             spellcheck="false" enterkeyhint="go" value="correct horse battery staple" />
    </div>
    <button class="run-btn" id="run-btn" type="submit">Run Benchmark</button>
    <div class="control-group control-group-check">
      <label class="check-label" for="reuse-salt">
        <input id="reuse-salt" name="reuse-salt" type="checkbox" />
        <span>Reuse salt across runs</span>
      </label>
      <span class="check-hint" id="reuse-salt-hint">
        Off: fresh random salt each run (correct). On: pin one salt to see
        identical passwords derive identical keys.
      </span>
    </div>
    <details class="params-advanced" id="params-advanced">
      <summary>Cost parameters</summary>
      <p class="params-hint">
        Defaults follow current guidance (NIST SP 800-132, RFC 7914, OWASP).
        Lower them to see how derivation time collapses — and with it,
        brute-force resistance.
      </p>
      <fieldset class="param-set">
        <legend>PBKDF2-SHA256</legend>
        <div class="control-group control-group-num">
          <label for="pbkdf2-iterations">Iterations</label>
          <input id="pbkdf2-iterations" name="pbkdf2-iterations" type="number"
                 inputmode="numeric" min="1" max="10000000" step="1" value="600000" />
        </div>
        <div class="preset-row">
          <button type="button" class="preset-btn" data-preset-target="pbkdf2-iterations" data-preset-weak="1000" data-preset-strong="600000">Weaken: 1,000 iterations</button>
          <span class="preset-hint">a cliff most newcomers never find by typing</span>
        </div>
      </fieldset>
      <fieldset class="param-set">
        <legend>scrypt</legend>
        <div class="control-group control-group-num">
          <label for="scrypt-n">N (cost, power of 2)</label>
          <input id="scrypt-n" name="scrypt-n" type="number" inputmode="numeric"
                 min="2" max="4194304" step="1" value="131072" />
        </div>
        <div class="control-group control-group-num">
          <label for="scrypt-r">r (block size)</label>
          <input id="scrypt-r" name="scrypt-r" type="number" inputmode="numeric"
                 min="1" max="64" step="1" value="8" />
        </div>
        <div class="control-group control-group-num">
          <label for="scrypt-p">p (parallelism)</label>
          <input id="scrypt-p" name="scrypt-p" type="number" inputmode="numeric"
                 min="1" max="16" step="1" value="1" />
        </div>
      </fieldset>
      <fieldset class="param-set">
        <legend>Argon2id</legend>
        <div class="control-group control-group-num">
          <label for="argon2-time">Time (passes)</label>
          <input id="argon2-time" name="argon2-time" type="number" inputmode="numeric"
                 min="1" max="20" step="1" value="3" />
        </div>
        <div class="control-group control-group-num">
          <label for="argon2-memory">Memory (KiB)</label>
          <input id="argon2-memory" name="argon2-memory" type="number" inputmode="numeric"
                 min="8" max="1048576" step="8" value="65536" />
        </div>
        <div class="control-group control-group-num">
          <label for="argon2-parallelism">Parallelism (lanes)</label>
          <input id="argon2-parallelism" name="argon2-parallelism" type="number" inputmode="numeric"
                 min="1" max="16" step="1" value="4" />
        </div>
        <div class="preset-row">
          <button type="button" class="preset-btn" data-preset-target="argon2-memory" data-preset-weak="8192" data-preset-strong="65536">Weaken: 8 MiB memory</button>
          <span class="preset-hint">below RFC 9106's 64 MiB recommended option — the RAM wall shrinks 8&times;</span>
        </div>
      </fieldset>
    </details>
  </form>
  <section class="results" id="results" aria-live="polite" aria-busy="false"
           tabindex="-1" aria-label="Benchmark results">${renderPlaceholder()}</section>
  ${renderRecordWorkshop()}
  <section id="challenge"></section>
</main>
`;

function setupBenchmark(): void {
  const form = document.getElementById('bench-form') as HTMLFormElement;
  const runBtn = document.getElementById('run-btn') as HTMLButtonElement;
  const passwordInput = document.getElementById('password-input') as HTMLInputElement;
  const resultsDiv = document.getElementById('results')!;

  // Read a positive integer from a number input, falling back to its default
  // (`value` attribute) when the field is blank or invalid.
  function intFrom(id: string): number {
    const el = document.getElementById(id) as HTMLInputElement | null;
    const raw = Number(el?.value);
    const fallback = Number(el?.defaultValue) || 0;
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fallback;
  }

  // A single pinned salt for the "reuse salt" teaching mode. Generated once and
  // reused for every run while the toggle stays checked, so identical inputs
  // reproduce identical keys — the visible symptom of the rainbow-table failure.
  const pinnedSalt = crypto.getRandomValues(new Uint8Array(16));

  function readOptions(): RunOptions {
    const reuse = (document.getElementById('reuse-salt') as HTMLInputElement | null)?.checked;
    return {
      pbkdf2Iterations: intFrom('pbkdf2-iterations'),
      scryptN: intFrom('scrypt-n'),
      scryptR: intFrom('scrypt-r'),
      scryptP: intFrom('scrypt-p'),
      argon2Time: intFrom('argon2-time'),
      argon2Memory: intFrom('argon2-memory'),
      argon2Parallelism: intFrom('argon2-parallelism'),
      fixedSalt: reuse ? pinnedSalt : undefined,
    };
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = passwordInput.value;
    if (!password) {
      passwordInput.focus();
      return;
    }

    // RFC 9106 couples Argon2id's two cost knobs: m must be at least 8*p. The
    // memory field advertises `min="8"`, which is only true at p=1, so the
    // shipped p=4 makes every value below 32 a run that cannot happen. Left to
    // the library, that surfaced as `"m" (memory) must be at least 8*p bytes` —
    // a message that names neither field, quotes the wrong unit (this KDF's m
    // is in KiB, not bytes), and offers no correction. WCAG 3.3.1 asks for the
    // item in error to be identified and 3.3.3 for a suggestion when one is
    // known; both are known here, so say them.
    const check = readOptions();
    const minMemory = 8 * check.argon2Parallelism!;
    if (check.argon2Memory! < minMemory) {
      resultsDiv.innerHTML =
        `<div class="status status-error" role="alert">Argon2id memory is ` +
        `${check.argon2Memory!.toLocaleString()} KiB, but with ${check.argon2Parallelism} ` +
        `lanes of parallelism it must be at least ${minMemory.toLocaleString()} KiB ` +
        `(RFC 9106 requires m &ge; 8&times;p). Raise <strong>Memory (KiB)</strong> to ` +
        `${minMemory.toLocaleString()} or more, or lower <strong>Parallelism (lanes)</strong>.</div>`;
      (document.getElementById('argon2-memory') as HTMLInputElement | null)?.focus();
      return;
    }

    runBtn.disabled = true;
    resultsDiv.setAttribute('aria-busy', 'true');
    resultsDiv.innerHTML = renderRunning();

    try {
      const opts = readOptions();
      const { results, salt } = await runAll(password, opts);
      resultsDiv.innerHTML = renderResults(results, {
        saltReused: !!opts.fixedSalt,
        salt,
      });
      // Wire the interactive exhibits injected into the results markup: the
      // linear/log memory-chart toggle and the attacker-rig lane visualization.
      wireMemChartToggle(resultsDiv);
      wireAttackerRig(resultsDiv);
    } catch (err) {
      const safeMsg = (err instanceof Error ? err.message : String(err)).replace(/</g, '&lt;').replace(/>/g, '&gt;');
      resultsDiv.innerHTML = `<div class="status status-error" role="alert">Error: ${safeMsg}</div>`;
    } finally {
      runBtn.disabled = false;
      resultsDiv.setAttribute('aria-busy', 'false');
    }
  });
}

// Guided weak-vs-strong toggle: newcomers who don't know good parameter ranges
// won't discover the cliff by hand-typing. Each preset button flips its target
// cost input between a strong (default) and a deliberately weak value, so the
// resulting jump in attacker guesses/sec after re-running is a one-click reveal.
function setupPresets(): void {
  document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
    const targetId = btn.dataset.presetTarget!;
    const weak = btn.dataset.presetWeak!;
    const strong = btn.dataset.presetStrong!;
    const input = document.getElementById(targetId) as HTMLInputElement | null;
    if (!input) return;
    const baseLabel = btn.textContent ?? '';
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => {
      const nowWeak = input.value !== weak;
      input.value = nowWeak ? weak : strong;
      btn.classList.toggle('is-weak', nowWeak);
      btn.setAttribute('aria-pressed', nowWeak ? 'true' : 'false');
      btn.textContent = nowWeak ? 'Restore strong default' : baseLabel;
      // Keep the "Cost parameters" panel open so the change is visible.
      const panel = document.getElementById('params-advanced') as HTMLDetailsElement | null;
      if (panel) panel.open = true;
    });
  });
}

setupBenchmark();
setupPresets();
wireRecordWorkshop();
mountKdfArenaChallenge(document.querySelector<HTMLElement>('#challenge')!);

// The exhibit strip: a jump link to every exhibit. The link of the part being
// read is marked aria-current, which underlines it in the accent.
function setupExhibitStrip(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>('nav.exhibit-strip a.exhibit-strip-item')];
  const targets = links.map((link) => document.getElementById(link.hash.slice(1)));
  const markCurrent = (): void => {
    // A part is current from the moment its top reaches the line just under
    // the sticky top bar. Above the first exhibit no part is marked.
    let current = -1;
    targets.forEach((target, i) => {
      if (target && target.getBoundingClientRect().top <= 100) current = i;
    });
    links.forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  };
  markCurrent();
  window.addEventListener('scroll', markCurrent, { passive: true });
}

setupExhibitStrip();
