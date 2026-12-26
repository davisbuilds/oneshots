import { FILM_DURATION, FILM_ACTS, CAMERA_PRESETS } from './timeline.js';
import { computeTelemetry } from './physics.js';

function formatTimecode(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export class ObservatoryUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.hudVisible = true;
    this.drawerOpen = false;
    this._bindElements();
    this._wireEvents();
  }

  _bindElements() {
    this.hudRoot = document.getElementById('hud');
    this.openTitle = document.getElementById('open-title');
    this.closeTitle = document.getElementById('close-title');
    this.modeBadge = document.getElementById('mode-badge');
    this.actLabel = document.getElementById('act-label');
    this.playToggleBtn = document.getElementById('btn-play');
    this.modeToggleBtn = document.getElementById('btn-mode');
    this.audioToggleBtn = document.getElementById('btn-audio');
    this.raysToggleBtn = document.getElementById('btn-rays');
    this.raysLegendEl = document.getElementById('rays-legend');
    this.drawerToggleBtn = document.getElementById('btn-controls');
    this.drawerEl = document.getElementById('control-drawer');
    this.scrubber = document.getElementById('timeline-scrubber');
    this.timecode = document.getElementById('timecode');
    this.chaptersEl = document.getElementById('chapter-marks');

    this.telR = document.getElementById('tel-r');
    this.telSpin = document.getElementById('tel-spin');
    this.telVel = document.getElementById('tel-vel');
    this.telZ = document.getElementById('tel-z');
    this.telDtau = document.getElementById('tel-dtau');
    this.telFps = document.getElementById('tel-fps');

    this.spinSlider = document.getElementById('ctrl-spin');
    this.spinVal = document.getElementById('val-spin');
    this.iscoVal = document.getElementById('val-isco');
    this.incSlider = document.getElementById('ctrl-inc');
    this.incVal = document.getElementById('val-inc');
    this.tempSlider = document.getElementById('ctrl-temp');
    this.tempVal = document.getElementById('val-temp');
    this.turbSlider = document.getElementById('ctrl-turb');
    this.turbVal = document.getElementById('val-turb');
    this.qualitySelect = document.getElementById('ctrl-quality');
    this.presetContainer = document.getElementById('preset-buttons');

    this.scrubber.max = String(FILM_DURATION);
    this._renderChapters();
    this._renderPresets();
  }

  _renderChapters() {
    this.chaptersEl.innerHTML = '';
    for (const act of FILM_ACTS) {
      const btn = document.createElement('button');
      btn.className = 'chapter-btn';
      btn.type = 'button';
      btn.textContent = `${act.name} · ${act.subtitle}`;
      btn.dataset.start = String(act.start);
      btn.addEventListener('click', () => this.cb.onSeek(act.start + 0.1));
      this.chaptersEl.appendChild(btn);
    }
  }

  _renderPresets() {
    this.presetContainer.innerHTML = '';
    for (const [key, preset] of Object.entries(CAMERA_PRESETS)) {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';
      btn.type = 'button';
      btn.textContent = preset.label;
      btn.dataset.preset = key;
      btn.addEventListener('click', () => this.cb.onPreset(key));
      this.presetContainer.appendChild(btn);
    }
  }

  _wireEvents() {
    this.playToggleBtn.addEventListener('click', () => this.cb.onTogglePlay());
    this.modeToggleBtn.addEventListener('click', () => this.cb.onToggleMode());
    this.audioToggleBtn.addEventListener('click', () => this.cb.onToggleAudio());
    this.raysToggleBtn.addEventListener('click', () => this.cb.onToggleRays());
    this.drawerToggleBtn.addEventListener('click', () => {
      this.drawerOpen = !this.drawerOpen;
      this.drawerEl.classList.toggle('open', this.drawerOpen);
      this.drawerToggleBtn.setAttribute('aria-expanded', String(this.drawerOpen));
    });

    this.scrubber.addEventListener('input', () => {
      this.cb.onSeek(Number(this.scrubber.value));
    });

    this.spinSlider.addEventListener('input', () => {
      this.cb.onParam('spin', Number(this.spinSlider.value));
    });
    this.incSlider.addEventListener('input', () => {
      this.cb.onParam('inclinationDeg', Number(this.incSlider.value));
    });
    this.tempSlider.addEventListener('input', () => {
      this.cb.onParam('diskTemp', Number(this.tempSlider.value));
    });
    this.turbSlider.addEventListener('input', () => {
      this.cb.onParam('diskTurb', Number(this.turbSlider.value));
    });
    this.qualitySelect.addEventListener('change', () => {
      this.cb.onQuality(this.qualitySelect.value);
    });
  }

  setHudVisible(visible) {
    this.hudVisible = visible;
    this.hudRoot.classList.toggle('hidden-hud', !visible);
  }

  setDrawerOpen(open) {
    this.drawerOpen = open;
    this.drawerEl.classList.toggle('open', open);
    this.drawerToggleBtn.setAttribute('aria-expanded', String(open));
  }

  update(state, meta) {
    if (this.openTitle) {
      const aOpen = state.openTitleAlpha ?? 0;
      this.openTitle.style.opacity = aOpen.toFixed(3);
      this.openTitle.style.visibility = aOpen > 0.005 ? 'visible' : 'hidden';
    }
    if (this.closeTitle) {
      const aClose = state.closeTitleAlpha ?? 0;
      this.closeTitle.style.opacity = aClose.toFixed(3);
      this.closeTitle.style.visibility = aClose > 0.005 ? 'visible' : 'hidden';
    }

    if (!this.hudVisible) return;

    const tel = computeTelemetry(state.camPos, state.spin, state.infallBlend ?? 0);
    this.telR.textContent = `${tel.rOverRs.toFixed(2)} r_s`;
    this.telSpin.textContent = tel.a.toFixed(3);
    this.telVel.textContent = `${tel.vOverC.toFixed(3)} c`;
    this.telZ.textContent = tel.redshiftZ < 10 ? tel.redshiftZ.toFixed(2) : '>10';
    this.telDtau.textContent = tel.timeDilation.toFixed(3);
    this.telFps.textContent = `${Math.round(meta.fps)} FPS`;

    this.modeBadge.textContent = meta.mode === 'film' ? 'CINEMA FILM' : 'EXPLORE';
    this.actLabel.textContent = state.act ? `${state.act.name} — ${state.act.subtitle}` : 'Interactive Orbit';
    this.playToggleBtn.textContent = meta.playing ? 'Pause' : 'Play';
    this.modeToggleBtn.textContent = meta.mode === 'film' ? 'Explore' : 'Play Film';
    this.audioToggleBtn.textContent = meta.muted ? 'Audio Off' : 'Audio On';
    this.audioToggleBtn.classList.toggle('active', !meta.muted);
    this.raysToggleBtn.classList.toggle('active', meta.raysVisible);
    if (this.raysLegendEl) {
      this.raysLegendEl.classList.toggle('visible', meta.raysVisible);
    }

    if (document.activeElement !== this.scrubber) {
      this.scrubber.value = meta.filmTime.toFixed(2);
    }
    this.timecode.textContent = `${formatTimecode(meta.filmTime)} / ${formatTimecode(FILM_DURATION)}`;

    if (document.activeElement !== this.spinSlider) {
      this.spinSlider.value = state.spin.toFixed(3);
    }
    this.spinVal.textContent = state.spin.toFixed(3);
    this.iscoVal.textContent = `r_ISCO ${(tel.rIsco / 2).toFixed(2)} r_s · r_+ ${(tel.rHorizon / 2).toFixed(2)} r_s`;
    this.tempVal.textContent = `${Math.round(state.diskTemp)} K`;
    this.turbVal.textContent = `${Math.round((state.diskTurb ?? 0.86) * 100)}%`;
    this.incVal.textContent = `${Math.round(meta.inclinationDeg)}°`;
    if (document.activeElement !== this.incSlider) {
      this.incSlider.value = String(Math.round(meta.inclinationDeg));
    }
  }
}
