// Main game controller

import { loadContinentData } from './geo-data.js';
import { getHighScore, getAllHighScores } from './high-scores.js';
import { playClick, isMuted, setMuted } from './sounds.js';
import { MenuGlobe } from './menu-globe.js';
import { QuizGame } from './quiz-game.js';
import { PACKS } from './quiz/packs.js';
import { localDateKey, loadDaily, streak, dailyNumber } from './quiz/daily.js';
import { RankLineGame } from './rank-line-game.js';
import { TopNGame } from './top-n-game.js';
import { NamesGame } from './names-game.js';
import { DataExplorer } from './data-explorer.js';
import { FlagRing } from './flag-ring.js';
import { ScoresScreen } from './scores-screen.js';
import { openCountryPanel, closeCountryPanel } from './country-panel.js';
import { readRoute, writeRoute } from './router.js';
import { DrawGame, DRAW_SCREENS } from './draw-game.js';
import { initHoverZoom } from './hover-zoom.js';
import { initTips } from './tip.js';

initHoverZoom();
initTips();

const STATES = {
  MENU: 'menu',
  ...DRAW_SCREENS,
  FLAG_RING: 'flag-ring',
  RANK_LINE: 'rank-line',
  TOP_N: 'top-n',
  NAMES: 'names',
  EXPLORE: 'explore',
  SCORES: 'scores',
  QUIZ: 'quiz'
};

const viewport = document.querySelector('meta[name="viewport"]');
const viewportBase = viewport?.content;

function lockZoom(on) {
  if (!viewport) return;
  const next = on ? `${viewportBase}, maximum-scale=1.0` : viewportBase;
  if (viewport.content !== next) viewport.content = next;
}

class Game {
  constructor() {
    this.state = STATES.MENU;

    this.screens = {
      menu: document.getElementById('screen-menu'),
      'draw-menu': document.getElementById('screen-draw-menu'),
      prompt: document.getElementById('screen-prompt'),
      peek: document.getElementById('screen-peek'),
      drawing: document.getElementById('screen-drawing'),
      placing: document.getElementById('screen-placing'),
      results: document.getElementById('screen-results'),
      freestyle: document.getElementById('screen-freestyle'),
      compare: document.getElementById('screen-compare'),
      'flag-ring': document.getElementById('screen-flag-ring'),
      'rank-line': document.getElementById('screen-rank-line'),
      'top-n': document.getElementById('screen-top-n'),
      names: document.getElementById('screen-names'),
      'explore': document.getElementById('screen-explore'),
      'scores': document.getElementById('screen-scores'),
      quiz: document.getElementById('screen-quiz')
    };

    this.drawGame = new DrawGame({
      showScreen: (state) => this.showScreen(state),
      getState: () => this.state,
    });
    this.menuGlobe = new MenuGlobe(document.getElementById('menu-globe-canvas'));
    this.quizGame = new QuizGame(
      document.getElementById('quiz-game-container'),
      () => this.showScreen(STATES.MENU),
      (segments, params) => this._route(segments, params)
    );
    this.rankLineGame = new RankLineGame(
      document.getElementById('rank-line-container'),
      () => this.showScreen(STATES.MENU),
      (datasetId) => this._route(['rank', datasetId])
    );
    this.topNGame = new TopNGame(
      document.getElementById('top-n-container'),
      () => this.showScreen(STATES.MENU)
    );
    this.namesGame = new NamesGame(
      document.getElementById('names-container'),
      () => this.showScreen(STATES.MENU),
      (segments) => this._route(segments)
    );
    this.dataExplorer = new DataExplorer(
      document.getElementById('explore-container'),
      () => this.showScreen(STATES.MENU),
      (datasetId) => this.startRankLine(datasetId),
      ({ about, view, metric, continent, gaps, sort, focus, lang }) => this._route(
        about ? ['about', view === 'sources' ? null : view] : ['explore', view === 'rank' ? null : view],
        { metric, continent, gaps, sort, focus, lang },
      )
    );
    this.scoresScreen = new ScoresScreen(
      document.getElementById('scores-container'),
      () => this.showScreen(STATES.MENU)
    );
    this.flagRing = new FlagRing(
      document.getElementById('flag-ring-container'),
      () => this.showScreen(STATES.MENU),
      (params) => this._route(['flag-ring'], params)
    );

    this._bindEvents();
  }

  async init() {
    await loadContinentData();
    this.drawGame.init();
    this._syncScoresButton();
    this._syncDailyCard();
    this._updateHighScoreDisplay();
    // A typed or pasted hash, and Back/Forward, both re-enter the route. The app's own
    // writes go through history.replaceState, which fires neither — so no guard needed.
    window.addEventListener('hashchange', () => this._applyRoute());
    window.addEventListener('popstate', () => this._applyRoute());
    this._applyRoute();
  }

  // #/draw/quick3, #/explore/map?metric=population, #/country/se … anything unknown
  // falls back to the menu rather than a blank screen.
  _applyRoute() {
    const { segments, params } = readRoute();
    const [head, sub] = segments;
    // A hash change is not a reload, so a panel opened on the old route would hang
    // around over the new screen.
    if (head !== 'country') closeCountryPanel();
    if (PACKS[head]) { this.startPack(head, sub || null, segments[2] || null, params.get('seed')); return; }
    switch (head) {
      case 'draw':
        if (!sub) { this.drawGame.openDrawMenu(); return; }
        // Before the mode starts: _startGame() reads these.
        this.drawGame.applyToggleParams(params);
        if (sub === 'country') {
          if (segments[2]) { this.drawGame.startCountryList(segments[2]); return; }
          this.drawGame.openDrawMenu();
          return;
        }
        if (!this.drawGame.startMode(sub)) this.drawGame.openDrawMenu();
        return;
      case 'top10': this.startTopN(); return;
      case 'names': this.startNames(sub || null, segments[2] || null); return;
      case 'rank': this.startRankLine(sub || null); return;
      case 'quiz': this.startQuiz(sub || null, params.get('seed')); return;
      case 'flag-ring': this.startFlagRing(params); return;
      case 'scores': this.openScores(); return;
      case 'explore':
      case 'about':
        this.startExplore(params.get('metric') || 'gdp-nominal', {
          view: sub || (head === 'about' ? 'sources' : 'rank'),
          continent: params.get('continent') || null,
          focus: params.get('focus') || null,
          gaps: params.get('gaps') === '1',
          sort: params.get('sort') || null,
          lang: params.get('lang') || null,
        });
        return;
      case 'country':
        // showScreen(MENU) rewrites the hash to #/, so the country goes back on after.
        this.showScreen(STATES.MENU);
        if (sub) {
          const trade = { trade: params.get('trade'), side: params.get('side') };
          openCountryPanel(sub, { trade });
          this._route(['country', sub], trade);
        }
        return;
      default:
        this.showScreen(STATES.MENU);
    }
  }

  // A draw URL carries the draw toggles; DrawGame writes those.
  _route(segments, params) {
    if (segments[0] === 'draw') this.drawGame.route(segments, params);
    else writeRoute(segments, params);
  }


  _updateHighScoreDisplay() {
    const buttons = [
      ...this.drawGame.highScoreButtons(),
      { id: 'btn-activity-flags', key: 'flag-quiz-10' },
      { id: 'btn-activity-flag-pie', key: 'flag-pie' },
      { id: 'btn-activity-native', key: 'native' },
      { id: 'btn-activity-flag-picker', key: 'flag-picker-10' },
    ];
    for (const { id, key } of buttons) {
      const btn = document.getElementById(id);
      const hs = getHighScore(key);
      if (hs && btn) {
        let badge = btn.querySelector('.hs-badge');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'hs-badge';
          btn.appendChild(badge);
        }
        badge.textContent = key === 'streak'
          ? `Best: ${hs.score} streak`
          : `Best: ${hs.score}`;
      }
    }
  }

  _bindEvents() {
    // Hub activity cards
    document.getElementById('btn-activity-draw').addEventListener('click', () => this.drawGame.openDrawMenu());
    document.getElementById('btn-activity-rank').addEventListener('click', () => this.startRankLine());
    document.getElementById('btn-activity-top-n').addEventListener('click', () => this.startTopN());
    document.getElementById('btn-activity-shape').addEventListener('click', () => this.startPack('shape'));
    document.getElementById('btn-activity-names').addEventListener('click', () => this.startNames());
    document.getElementById('btn-activity-native').addEventListener('click', () => this.startPack('native'));
    // Windows' emoji font has no 🪜 and draws flag emoji as letters.
    if (/win/i.test(navigator.userAgentData?.platform || navigator.platform || '')) {
      document.getElementById('top-n-icon').textContent = '🌍🔝';
      document.getElementById('flag-ring-icon').textContent = '🏳️🏆';
    }
    document.getElementById('btn-activity-flags').addEventListener('click', () => this.startPack('flags'));
    document.getElementById('btn-activity-flag-pie').addEventListener('click', () => this.startPack('flag-pie'));
    document.getElementById('btn-activity-flag-picker').addEventListener('click', () => this.startPack('flag-picker'));
    document.getElementById('btn-activity-flag-ring').addEventListener('click', () => this.startFlagRing());
    document.getElementById('btn-activity-explore').addEventListener('click', () => this.startExplore());
    const daily = document.getElementById('btn-daily-quiz');
    daily.addEventListener('click', () => this.startQuiz('daily'));
    daily.addEventListener('keydown', (e) => {
      if (e.target === daily && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.startQuiz('daily'); }
    });
    // The link sits inside the daily card; it navigates by its own href.
    document.getElementById('btn-random-quiz').addEventListener('click', (e) => e.stopPropagation());
    document.getElementById('btn-activity-scores').addEventListener('click', () => this.openScores());
    const soundBtn = document.getElementById('btn-sound');
    const paintSound = () => {
      const waves = isMuted()
        ? '<path d="M16 9l5 6M21 9l-5 6"/>'
        : '<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>';
      soundBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        + '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>' + waves + '</svg>';
      soundBtn.setAttribute('aria-pressed', String(isMuted()));
      soundBtn.setAttribute('aria-label', isMuted() ? 'Unmute sound effects' : 'Mute sound effects');
    };
    soundBtn.addEventListener('click', () => { setMuted(!isMuted()); paintSound(); if (!isMuted()) playClick(); });
    paintSound();
  }

  showScreen(state) {
    if (state === STATES.MENU) writeRoute([]);
    if (state !== STATES.FLAG_RING) this.flagRing.stop();
    lockZoom(state === STATES.FLAG_RING);
    this.state = state;
    // Other screens change the same setting.
    if (state === STATES.DRAW_MENU) this.drawGame.syncTerritories();
    for (const [name, el] of Object.entries(this.screens)) {
      el.classList.toggle('active', name === state);
    }
    // Globe background on menu-like screens; off during gameplay
    const globeStates = [STATES.MENU, STATES.DRAW_MENU, STATES.RANK_LINE, STATES.TOP_N, STATES.NAMES, STATES.EXPLORE, STATES.SCORES, STATES.QUIZ];
    const bg = document.getElementById('app-bg');
    if (globeStates.includes(state)) {
      if (bg) bg.classList.remove('hidden');
      this.menuGlobe.start();
    } else {
      if (bg) bg.classList.add('hidden');
      this.menuGlobe.stop();
    }

    // Reset transient mode state when returning to the hub
    if (state === STATES.MENU) {
      this._syncScoresButton();
      this._syncDailyCard();
      this._updateHighScoreDisplay();
      this.drawGame.leave();
    }
  }

  _syncDailyCard() {
    const key = localDateKey();
    const entry = loadDaily(key);
    const n = streak(key);
    document.getElementById('daily-quiz-title').textContent = `Daily Quiz #${dailyNumber(key)}`;
    document.getElementById('daily-quiz-state').textContent = entry?.done
      ? `done · ${entry.score}/500`
      : entry ? `in progress · ${entry.answers.length}/5` : 'ready';
    const st = document.getElementById('daily-quiz-streak');
    st.hidden = !n;
    st.textContent = `🔥${n}`;
  }

  _syncScoresButton() {
    document.getElementById('btn-activity-scores').hidden = !Object.keys(getAllHighScores()).length;
  }

  // #/<pack>[/<level>] — a menu game played on the quiz screen (js/quiz/packs.js).
  async startPack(id, level = null, pool = null, seed = null) {
    await this.quizGame.loadData();
    this.showScreen(STATES.QUIZ);
    const n = Number(seed);
    this.quizGame.startPack(id, level, pool, { seed: seed != null && Number.isFinite(n) ? n : undefined });
  }

  // #/quiz is the quiz home; #/quiz/daily|easy|hard plays. ?seed= replays a random round.
  async startQuiz(mode = null, seed = null) {
    await this.quizGame.loadData();
    this.showScreen(STATES.QUIZ);
    if (['daily', 'easy', 'hard'].includes(mode)) {
      const n = Number(seed);
      this.quizGame.start(mode, { seed: seed != null && Number.isFinite(n) ? n : undefined });
    } else {
      this.quizGame.showHome();
    }
  }


  async startFlagRing(params) {
    await this.flagRing.loadData();
    this.showScreen(STATES.FLAG_RING);
    this.flagRing.start(params);
  }

  async startRankLine(datasetId = null) {
    this._route(['rank', datasetId]);
    await this.rankLineGame.loadData();
    this.showScreen(STATES.RANK_LINE);
    if (datasetId) this.rankLineGame.start(datasetId);
    else this.rankLineGame.showPicker();
  }

  async startTopN() {
    this._route(['top10']);
    await this.topNGame.loadData();
    this.showScreen(STATES.TOP_N);
    this.topNGame.showPicker();
  }

  async startNames(setId = null, letter = null) {
    await this.namesGame.loadData();
    this.showScreen(STATES.NAMES);
    if (letter) this.namesGame.start(setId, letter);
    else this.namesGame.showPicker(setId || undefined);
  }


  async openScores() {
    this._route(['scores']);
    await this.scoresScreen.loadData();
    this.showScreen(STATES.SCORES);
    this.scoresScreen.start();
  }

  async startExplore(datasetId = 'gdp-nominal', { view = 'rank', continent = null, gaps = false, sort = null, focus = null, lang = null } = {}) {
    await this.dataExplorer.loadData();
    this.showScreen(STATES.EXPLORE);
    this.dataExplorer.start(datasetId, { view, continent, gaps, sort, focus, lang });
  }

}

try {
  const game = new Game();
  game.init().catch(err => {
    console.error('Failed to initialize:', err);
    document.body.innerHTML = `<pre style="color:red;padding:20px">Init error: ${err.message}\n${err.stack}</pre>`;
  });
} catch (err) {
  console.error('Constructor error:', err);
  document.body.innerHTML = `<pre style="color:red;padding:20px">Constructor error: ${err.message}\n${err.stack}</pre>`;
}