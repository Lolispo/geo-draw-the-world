// Data Explorer — browse the collected datasets as ranked country lists,
// filterable by continent and sortable. Read-only learning view.

import { loadDatasets, loadEntities, loadAliases, loadFlagColors, getFlagColors, getDatasetList, getDataset, getContinents, getEntries, getEntitiesList, inCountryPool, getMetricMeta, formatValue, getAliases, getRank, getEntity, getKnownGap, getRawData, liveCounts, loadAttributes, loadElectricity, loadFlagColors as _lfc } from './datasets.js';
import { readFlagColors, missingFromImage } from './flag-colors.js';
import { runDataChecks, runScoringChecks } from './data-health.js';
import { scoreCeilings, ceilingByCode } from './score-health.js';
import { openCountryPanel } from './country-panel.js';
import { drawSilhouette, drawPixelGrid } from './silhouette.js';
import { ExplorerMap } from './explorer-map.js';
import { loadWorldOutlines } from './geo-data.js';
import { flagUrl } from './flags.js';
import { allows } from './dataset-games.js';
import { loadBorders, markBorders } from './borders.js';
import { valuesFor } from './dataset-values.js';
import { renderGamesOverview } from './games-overview.js';
import { createDropdown } from './dropdown.js';
import { REGION_SETS, REGION_METRICS, regionSet, regionMetricFor, loadRegions } from './regions.js';
import { loadEmblems, emblemUrl, emblemFile } from './emblems.js';
import { loadHeritage, allSites, siteCard } from './heritage.js';
import { loadRelations, hasTrade } from './relations.js';
import { loadSources, allSources, formatAge, isStale, STALE_DAYS, sourcesRaw } from './sources.js';
import { getExploreTerritories, setExploreTerritories } from './settings.js';
import { auditRows, measureLabel, pixelAudit } from './quiz/audit.js';
import { loadShapeMasks } from './shape-match.js';
import { geoSummary } from './quiz/geo.js';
import { loadNative, loadLanguages } from './native-data.js';
import { nameGivesAway } from './quiz/generators/native.js';


// Big enough to tell Chile from Italy, small enough that 250 of them scroll. The grid
// gets more, because there the outline is the only thing on screen (TODOS #61).
const THUMB_SIZE = 48;
const GRID_THUMB_SIZE = 96;

// Stable shuffle: order by a hash of the code and a per-shuffle seed, so a re-render
// (a toggle, a resize) cannot reorder the grid under a scroll.
function seededRank(code, seed) {
  let h = 2166136261;
  const str = `${code}:${seed}`;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

// Picking a view is picking one of several, so it is a dropdown like every other
// choice in the bar (owner, 2026-10-11). The grid is a view in its own right rather
// than a toggle inside Shapes: both decide presentation, so both belong in one place.
const EXPLORE_VIEWS = [
  { id: 'rank', label: '📊 Rankings' },
  { id: 'map', label: '🗺️ Map' },
  { id: 'shapes', label: '🧩 Shapes' },
  { id: 'heritage', label: '🏛️ Heritage' },
  { id: 'languages', label: '🗣️ Languages' },
];
// About the game rather than the world: where the data comes from, what is missing, and
// the audits of what the games ask. Same component, its own page (#/about), so the
// explorer's list stays things an everyday reader came for (owner, 2026-12-06).
const ABOUT_VIEWS = [
  { id: 'sources', label: '🔗 Sources' },
  { id: 'coverage', label: '📋 Coverage' },
  { id: 'native', label: '📜 Own words' },
  { id: 'games', label: '🎮 Games' },
  { id: 'quiz', label: '❓ Quiz audit' },
];
const VIEWS = [...EXPLORE_VIEWS, ...ABOUT_VIEWS];
// The world and its continents share one kind of icon; a country picked from the same
// list shows its flag.
const GLOBE_OF = { Africa: '🌍', Europe: '🌍', Asia: '🌏', Oceania: '🌏', 'North America': '🌎', 'South America': '🌎' };
const isAbout = (view) => ABOUT_VIEWS.some((v) => v.id === view);

// One order list for every view that has rows. The table view used to own "by
// continent" and "random" for no reason anyone could name (owner, 2026-10-11), and
// High/Low simply follow whichever metric is selected.
const ORDERS = [
  { id: 'hi', label: 'High → Low' },
  { id: 'lo', label: 'Low → High' },
  { id: 'name', label: 'A → Z' },
  { id: 'continent', label: 'By continent' },
  { id: 'random', label: 'Random' },
];

// A country opened from here reads its figures with the Explorer's own territories setting.
const openPanel = (code) => openCountryPanel(code, { territories: getExploreTerritories() });

export class DataExplorer {
  constructor(containerEl, onFinish, onPlayDataset, onState = null) {
    this.container = containerEl;
    this.onFinish = onFinish;             // back to menu
    this.onPlayDataset = onPlayDataset;   // start the line game for a dataset id
    this.onState = onState;               // keep the URL on what is being looked at
    this._loaded = false;
    // Checking a flag's colours means decoding its image, so rows are checked as they
    // come into view rather than all 251 up front.
    this._colorChecks = new IntersectionObserver((entries, obs) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        obs.unobserve(en.target);
        en.target._checkColors?.();
      }
    }, { rootMargin: '150px' });

    this.datasetId = 'gdp-nominal';
    this.continent = null;   // null = All
    this.region = null;      // a REGION_SETS id: one country's states or provinces instead of the world
    this.higherFirst = true;
    this.view = 'rank';      // one of VIEWS
    this.order = 'hi';       // one of ORDERS, shared by the rows views
    this.showOutlines = false;  // the outline column, which is what the old Shapes table was
    // Natural by default: it groups where the data has gaps, which is what a reader
    // is looking for. The others are there to compare against (owner, 2026-10-11).
    this.bandScale = 'natural';   // 'natural' | 'rank' | 'log'
    this._shuffleSeed = 1;
    // Off by default: the extra line is for auditing the alias table (TODOS #40),
    // not for reading a ranking.
    this.showAliases = false;
    // Coverage only. `gapsOnly` hides both the entities with nothing missing and the
    // columns with nothing missing — at 251 rows x 17 columns the thing you are looking
    // for is a tenth of the table, and the other nine tenths are in the way (TODOS #70).
    this.gapsOnly = false;
    this.covSort = null;     // { key, dir } — null means by name
    this.healthOpen = false;
  }

  async loadData() {
    if (this._loaded) return;
    await loadDatasets();
    await loadEntities();
    await loadAliases();
    await loadFlagColors();
    // The Coverage health strip asks cross-file questions, so it needs the files the
    // rank views never touch.
    await Promise.all([loadAttributes(), loadElectricity(), loadEmblems(), loadHeritage(), loadRelations(), loadSources(), loadBorders()]);
    this._loaded = true;
  }

  start(datasetId = 'gdp-nominal', { view = 'rank', continent = null, gaps = false, sort = null, focus = null, lang = null } = {}) {
    this.lang = lang;
    this._focus = focus;     // one-shot: frame this country when the map first draws
    this.gapsOnly = !!gaps;
    this.covSort = sort ? { key: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? -1 : 1 } : null;
    this.datasetId = getDataset(datasetId) ? datasetId : getDatasetList()[0].id;
    // A URL can name a continent that is not one (TODOS #56); fall back to all.
    this.continent = getContinents().includes(continent) ? continent : null;
    this.higherFirst = getDataset(this.datasetId).higherFirst;
    this.view = VIEWS.some((v) => v.id === view) ? view : 'rank';
    // The same place in the URL as a continent, since it is picked from the same list.
    this.region = regionSet(continent) && this._regionView() ? continent : null;
    this.about = isAbout(this.view);
    this.order = this.view === 'shapes' ? 'name' : (this.higherFirst ? 'hi' : 'lo');
    this._render();
  }

  _render() {
    const c = this.container;
    // Thumbnails draw as they scroll into view; a re-render replaces every canvas the
    // old observer was watching, so it has to go with them.
    this._shapeObserver?.disconnect();
    this._shapeObserver = null;
    this._mapResize?.disconnect();
    this._mapResize = null;
    c.innerHTML = '';
    // A wall of photographs wants the screen, and so does a five-column table of
    // sources with URLs in it.
    c.classList.toggle('is-wide', this.view === 'heritage' || this.view === 'sources' || this.view === 'games' || this.view === 'quiz' || this.view === 'native' || this.view === 'languages');
    c.appendChild(this._renderHeader());
    c.appendChild(this._renderControls());
    this._listEl = document.createElement('div');
    this._listEl.className = 'explore-list'
      + (this.view === 'coverage' ? ' is-coverage' : '')
      + (this.view === 'sources' || this.view === 'games' || this.view === 'quiz' || this.view === 'native' ? ' is-sources' : '')
      + (this.view === 'languages' ? ' is-languages' : '')
      + (this.view === 'map' ? ' is-map' : '');
    c.appendChild(this._listEl);
    this.onState?.({
      // focus rides along, or the URL rewrite below would drop it before the map has
      // framed the country the reader asked for (TODOS #69).
      focus: this._focus,
      about: this.about,
      view: this.view, metric: this.about ? null : this.datasetId, continent: this.region || this.continent,
      gaps: this.view === 'coverage' && this.gapsOnly ? '1' : null,
      sort: this.view === 'coverage' && this.covSort
        ? (this.covSort.dir < 0 ? '-' : '') + this.covSort.key : null,
      lang: this.view === 'languages' ? this.lang : null,
    });
    this._renderBody();
  }

  _renderBody() {
    if (this.view !== 'map') this._mapView = null;   // leaving the map forgets its zoom
    if (this.view === 'sources') this._renderSources();
    else if (this.view === 'games') renderGamesOverview(this._listEl);
    else if (this.view === 'quiz') this._renderQuizAudit();
    else if (this.view === 'native') this._renderNative();
    else if (this.view === 'languages') this._renderLanguages();
    else if (this.region) this._renderRegions();
    else if (this.view === 'coverage') this._renderCoverage();
    else if (this.view === 'heritage') this._renderHeritage();
    else if (this.view === 'shapes') this._renderShapes();
    else if (this.view === 'map') this._renderMap();
    else this._renderList();
  }

  // The views that have something to say about a state.
  _regionView() { return this.view === 'rank' || this.view === 'map' || this.view === 'coverage'; }

  // The one ordering every rows view uses. High/Low read the selected metric; the
  // rest are metric-independent, which is why they belong everywhere rather than in
  // whichever view happened to grow them first.
  _ordered(rows, valueOf) {
    const by = this.order;
    if (by === 'hi' || by === 'lo') {
      const dir = by === 'hi' ? -1 : 1;
      return [...rows].sort((a, b) => {
        const [x, y] = [valueOf(a), valueOf(b)];
        if (x == null && y == null) return a.name.localeCompare(b.name);
        if (x == null) return 1;      // no figure sorts last either way
        if (y == null) return -1;
        return (x - y) * dir;
      });
    }
    if (by === 'continent') {
      return [...rows].sort((a, b) => (a.continent || '').localeCompare(b.continent || '')
        || a.name.localeCompare(b.name));
    }
    if (by === 'random') {
      return [...rows].sort((a, b) => seededRank(a.code, this._shuffleSeed) - seededRank(b.code, this._shuffleSeed));
    }
    return [...rows].sort((a, b) => a.name.localeCompare(b.name));
  }

  // A column toggle is one glyph: these turn a column on, they are not scope, and a
  // row of "X: Off" pills ate the bar (owner, 2026-10-11).
  _glyph(glyph, label, on, title, onToggle) {
    const b = document.createElement('button');
    b.className = 'btn btn-tool explore-glyph' + (on ? ' active' : '');
    b.textContent = glyph;
    b.dataset.label = label;
    b.title = title;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', title);
    b.addEventListener('click', onToggle);
    return b;
  }

  // entities.json names a territory's sovereign rather than coding it, so this maps
  // the name back to the entity once and keeps it.
  _sovereignOf(code) {
    if (!this._byName) {
      this._byName = new Map(getEntitiesList().map((e) => [e.name, e]));
    }
    const name = getEntity(code)?.sovereign;
    return name ? this._byName.get(name) || null : null;
  }

  // Everything in this view answers to the Explorer's own territories setting.
  _pool() {
    return { territories: getExploreTerritories() };
  }

  // On or off, so it is a pill — visibly not one of the dropdowns beside it.
  _pill(label, on, title, onToggle) {
    const b = document.createElement('button');
    b.className = 'btn btn-tool explore-pill' + (on ? ' active' : '');
    b.textContent = `${label}: ${on ? 'On' : 'Off'}`;
    b.title = title;
    b.setAttribute('aria-pressed', String(on));
    b.addEventListener('click', onToggle);
    return b;
  }

  // The same metric as the rankings, shaded onto the world (TODOS #48). Geometry is
  // loaded once and kept: it is ~1MB across the six region files.
  async _renderMap() {
    const list = this._listEl;
    if (!list) return;
    list.innerHTML = '';
    list.classList.add('is-map');

    const ds = getDataset(this.datasetId);
    const { wrap, canvas, legend, reset, wire } = this._mapFrame(list);

    if (!this._world) this._world = await loadWorldOutlines();
    // A re-render replaces the canvas, so the map is rebuilt around the new one.
    const map = new ExplorerMap(canvas, {
      onPick: (code) => openPanel(code),
      formatValue,
      sovereignOf: (code) => this._sovereignOf(code),
    });
    this._map = map;
    wire(map, {
      onViewChange: () => {
        this._focus = null;        // the reader has taken over; stop re-framing
        this._mapView = map.getView();
      },
    });

    // Shaded = what the rankings would list: pool rules, plus the continent filter.
    const scope = new Set(getEntries(this.datasetId, { continent: this.continent, ...this._pool() })
      .filter((e) => inCountryPool(e.code, this._pool())).map((e) => e.code));
    // Territories on means "show dependencies as themselves", and that cannot depend on
    // whether this particular metric has a row for them: World Bank reports most series
    // nationally only, so without this the toggle changed nothing on most metrics and
    // Aruba went on reading as the Netherlands (owner, 2026-10-25).
    if (getExploreTerritories()) {
      for (const e of getEntitiesList()) {
        if (e.sovereign && inCountryPool(e, this._pool())
          && (!this.continent || e.continent === this.continent)) scope.add(e.code);
      }
    }
    // Framed by the continent filter alone, never by the territories toggle.
    const frame = this.continent
      ? new Set(getEntitiesList().filter((e) => e.continent === this.continent).map((e) => e.code))
      : null;
    map.setWorld(this._world).setMetric({
      values: valuesFor(ds, getExploreTerritories()), format: ds.format, scope, frame, scale: this.bandScale,
    });
    // Every control rebuilds the map, and throwing the reader's zoom away each time
    // made the territories toggle unusable while zoomed in (owner, 2026-10-11).
    map.setView(this._mapView);
    map.render();
    reset.hidden = map.getView().scale <= 1;
    // Arriving at #/explore/map?focus=se frames Sweden. Every render builds a fresh
    // map, so the focus is re-applied until the reader moves the map themselves —
    // clearing it on the first render lost it whenever anything re-rendered.
    const applyFocus = () => {
      if (this._focus && map.focusOn(this._focus)) {
        reset.hidden = false;
        this._mapView = map.getView();
      }
    };

    this._fillLegend(legend, map, ds.name);

    // The legend has only just taken its share of the height, so the frame is only
    // now the size the reader will see — focusing before this clipped Sweden and
    // Algeria against the top edge (owner, 2026-10-11).
    applyFocus();

    // Refit when the window changes shape, and only while this view is on screen.
    this._mapResize?.disconnect();
    this._mapResize = new ResizeObserver(() => { map.render(); applyFocus(); });
    this._mapResize.observe(wrap);
  }

  // The map's frame, shared by the world and a country's regions: canvas, hover label,
  // reset button and legend. `wire` hooks a built map up to them.
  _mapFrame(list) {
    const wrap = document.createElement('div');
    wrap.className = 'explore-map';
    const canvas = document.createElement('canvas');
    canvas.className = 'explore-map-canvas';
    const tip = document.createElement('div');
    tip.className = 'explore-map-tip';
    tip.hidden = true;
    const legend = document.createElement('div');
    legend.className = 'explore-map-legend';
    // Zooming out all the way resets the view, but a button says so out loud — there is
    // no round to end here, so a map left zoomed in stays that way (TODOS #60).
    const reset = document.createElement('button');
    reset.className = 'btn btn-tool explore-map-reset';
    reset.textContent = '⤢ Reset view';
    reset.hidden = true;
    wrap.append(canvas, tip, reset);
    list.append(wrap, legend);
    const wire = (map, { onViewChange, label = (l) => l } = {}) => {
      reset.addEventListener('click', () => map.resetView());
      map.onViewChange = (scale) => { reset.hidden = scale <= 1; onViewChange?.(scale); };
      map.onHover = (text, ev) => {
        tip.hidden = !text;
        if (!text) return;
        tip.textContent = label(text, map.hovered);
        const r = wrap.getBoundingClientRect();
        tip.style.left = `${Math.min(ev.clientX - r.left + 12, r.width - tip.offsetWidth - 8)}px`;
        tip.style.top = `${ev.clientY - r.top + 12}px`;
      };
    };
    return { wrap, canvas, legend, reset, wire };
  }

  _fillLegend(legend, map, name) {
    legend.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'explore-map-legend-head';
    head.textContent = `${name} · ${map.bandCount()} bands ${map.bandBasis()} · darker = lower, brighter = higher`;
    legend.appendChild(head);
    for (const row of map.legendRows()) {
      const item = document.createElement('span');
      item.className = 'explore-legend-item';
      const sw = document.createElement('span');
      sw.className = 'explore-legend-swatch';
      sw.style.background = row.color;
      const lab = document.createElement('span');
      lab.textContent = row.label;
      item.append(sw, lab);
      legend.appendChild(item);
    }
  }

  // A ranking row's name, with a dim second name beside it on the same line.
  _nameCell(text, note, lang) {
    const name = document.createElement('span');
    name.className = 'explore-name';
    name.textContent = text;
    if (note) {
      const n = document.createElement('span');
      n.className = 'explore-aliases';
      n.textContent = note;
      if (lang) n.lang = lang;
      name.appendChild(n);
    }
    return name;
  }

  // One country's states or provinces: the ranking, the map or their coverage. The
  // country-only parts (flags, territories, the country panel) are left out on purpose,
  // since a state is not a country.
  async _renderRegions() {
    const list = this._listEl;
    if (!list) return;
    list.innerHTML = '';
    const set = regionSet(this.region);
    const metric = REGION_METRICS.find((m) => m.id === regionMetricFor(this.datasetId));
    const data = await loadRegions(set.id);
    if (this._listEl !== list || regionSet(this.region) !== set) return;   // re-rendered meanwhile
    if (this.view === 'coverage') { this._ensureRegions(); this._renderRegionCoverage(list, set, data); return; }
    const rows = data.regions.map((r) => ({ code: r.code, name: r.name, native: r.native, value: r[metric.id] }));

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.append(`${metric.name} — ${metric.blurb} · ${rows.length} ${set.noun} of `, this._parentLink(set, data));

    if (this.view === 'rank') {
      list.appendChild(blurb);
      this._ordered(rows, (e) => e.value).forEach((e, i) => {
        const row = document.createElement('div');
        row.className = 'explore-row';
        const rank = document.createElement('span');
        rank.className = 'explore-rank';
        rank.textContent = i + 1;
        const val = document.createElement('span');
        val.className = 'explore-value';
        val.textContent = e.value == null ? '—' : formatValue(metric.format, e.value);
        row.append(rank, this._nameCell(e.name, e.native, 'zh'), val);
        list.appendChild(row);
      });
      return;
    }

    list.classList.add('is-map');
    list.appendChild(blurb);
    const { wrap, canvas, legend, wire } = this._mapFrame(list);
    const map = new ExplorerMap(canvas, { onPick: () => {}, formatValue });
    const native = Object.fromEntries(rows.map((r) => [r.code, r.native]));
    wire(map, { label: (text, hit) => (native[hit?.code] ? `${text} · ${native[hit.code]}` : text) });
    map.setWorld(data.regions, { insets: data.insets }).setMetric({
      values: Object.fromEntries(rows.map((r) => [r.code, r.value])), format: metric.format, scope: null, frame: null, scale: this.bandScale,
    });
    map.render();
    this._fillLegend(legend, map, metric.name);
    this._mapResize?.disconnect();
    this._mapResize = new ResizeObserver(() => map.render());
    this._mapResize.observe(wrap);
  }

  _parentLink(set, data) {
    const parent = document.createElement('button');
    parent.className = 'explore-parent-link';
    parent.textContent = set.label;
    parent.addEventListener('click', () => openPanel(data.parent));
    return parent;
  }

  // The same question the country table answers — what is missing — for one region set.
  _renderRegionCoverage(list, set, data) {
    const COLS = [
      { label: 'Geo', has: (r) => r.polygons.length > 0 },
      { label: 'Pop', has: (r) => r.population != null, note: (r) => r.populationYear },
      { label: 'Area', has: (r) => r.area != null },
    ];
    const missing = data.regions.filter((r) => COLS.some((c) => !c.has(r)));
    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.append(`Coverage · ${data.regions.length} ${set.noun} of `, this._parentLink(set, data),
      ` · ${data.regions.length - missing.length} complete · ${missing.length} incomplete · `
      + 'kept apart from the countries, so no game or country list includes them');
    list.append(blurb, this._healthStrip());
    const rows = this.gapsOnly ? missing : data.regions;
    const table = document.createElement('table');
    table.className = 'coverage-table';
    const htr = document.createElement('tr');
    for (const h of ['Region', 'Code', ...COLS.map((c) => c.label), 'Pop year']) {
      const th = document.createElement('th');
      th.textContent = h;
      htr.appendChild(th);
    }
    const thead = document.createElement('thead');
    thead.appendChild(htr);
    const tbody = document.createElement('tbody');
    for (const r of rows) {
      const tr = document.createElement('tr');
      const cells = [r.native ? `${r.name} ${r.native}` : r.name, r.code.toUpperCase(),
        ...COLS.map((c) => (c.has(r) ? '✓' : '✗')), r.populationYear ?? ''];
      for (const text of cells) {
        const td = document.createElement('td');
        td.textContent = text;
        if (text === '✓' || text === '✗') td.className = `cov-cell ${text === '✓' ? 'ok' : 'no'}`;
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.append(thead, tbody);
    list.appendChild(table);
  }

  _select(options, value, onPick) {
    return createDropdown(options, value, onPick, { className: 'explore-select' });
  }

  _renderHeader() {
    const header = document.createElement('div');
    header.className = 'explore-header';

    const backBtn = document.createElement('button');
    backBtn.className = 'btn btn-tool';
    backBtn.textContent = '← Back';
    backBtn.addEventListener('click', () => this.onFinish(null));

    const title = document.createElement('h2');
    title.textContent = this.about ? 'About the data' : 'Data Explorer';

    header.append(backBtn, title);
    // The way between the two pages: quiet, at the far end of the header.
    const other = document.createElement('button');
    other.className = 'btn btn-tool explore-switch';
    other.textContent = this.about ? '🌍 Data Explorer' : 'ℹ️ About the data';
    other.addEventListener('click', () => {
      this.view = this.about ? 'rank' : 'sources';
      this.about = !this.about;
      this._render();
    });
    header.append(other);
    return header;
  }

  // One grammar, so the kind of control is visible before you read the label: a
  // dropdown picks one of several, a pill is on or off, and the single accent button
  // is the only thing that leaves the screen. The bar had grown into four kinds of
  // control with nothing to tell them apart (owner, 2026-10-11).
  _renderControls() {
    const bar = document.createElement('div');
    bar.className = 'explore-controls';
    const rankView = this.view === 'rank';
    const shapeView = this.view === 'shapes';
    const hasRows = rankView || shapeView;

    bar.appendChild(this._select(this.about ? ABOUT_VIEWS : EXPLORE_VIEWS, this.view, (v) => {
      this.view = v;
      if (!this._regionView()) this.region = null;
      // A view with no metric has nothing to call High or Low.
      if (v === 'shapes' && (this.order === 'hi' || this.order === 'lo')) this.order = this.order;
      this._render();
    }));

    if (this.region && this.view !== 'coverage') {
      bar.appendChild(this._select(REGION_METRICS.map((m) => ({ id: m.id, label: m.name })), regionMetricFor(this.datasetId),
        (v) => { this.datasetId = v === 'area' ? 'land-area' : 'population'; this._render(); }));
    } else if (hasRows || this.view === 'map') {
      bar.appendChild(this._select(
        getDatasetList().map((d) => ({ id: d.id, label: d.name })),
        this.datasetId,
        (v) => {
          this.datasetId = v;
          this.higherFirst = getDataset(v).higherFirst;   // reset to natural order
          if (this.order === 'hi' || this.order === 'lo') this.order = this.higherFirst ? 'hi' : 'lo';
          this._render();
        },
      ));
    }

    if (this.view === 'map') {
      bar.appendChild(this._select([
        { id: 'natural', label: 'Bands: natural groups',
          hint: 'Cut where the data itself has gaps, so a country that really stands apart gets a colour of its own. Where values are bunched, fewer colours.' },
        { id: 'rank', label: 'Bands: equal count',
          hint: 'The same number of countries in every colour. Answers "where does this place", but a spread-out top end can end up sharing one colour.' },
        { id: 'log', label: 'Bands: log scale',
          hint: 'Equal steps in orders of magnitude: each band is about the same multiple of the one below. Answers "how many times bigger".' },
      ], this.bandScale, (v) => { this.bandScale = v; this._renderBody(); }));
    }

    // A list of third parties has no continent and no territories; nor does the quiz
    // audit, which checks the playing pool with territories off.
    const pooled = this.view !== 'sources' && this.view !== 'games' && this.view !== 'quiz' && this.view !== 'native';
    if (pooled) {
      const regions = this._regionView()
        ? REGION_SETS.map((r) => ({ id: r.id, label: r.label, img: flagUrl(r.id, 'w40'), group: 'Inside a country' })) : [];
      bar.appendChild(this._select(
        [{ id: '', label: 'World', icon: '🌐' }, ...getContinents().map((c) => ({ id: c, label: c, icon: GLOBE_OF[c] || '🌐' })), ...regions],
        this.region || this.continent || '',
        (v) => {
          // A region swaps the whole set of rows, so the controls change with it.
          const wasRegion = !!this.region;
          this.region = regionSet(v) ? v : null;
          this.continent = this.region ? null : (v || null);
          if (wasRegion || this.region) this._render(); else this._renderBody();
        },
      ));
    }

    if (hasRows) {
      bar.appendChild(this._select(this.region ? ORDERS.filter((o) => o.id !== 'continent') : ORDERS, this.order, (v) => {
        // Picking Random again means "shuffle again", which is what anyone expects.
        if (v === 'random') this._shuffleSeed = Math.floor(Math.random() * 1e9);
        this.order = v;
        if (v === 'hi' || v === 'lo') this.higherFirst = v === 'hi';
        this._renderBody();
      }));

    }

    // Columns of the table, so they live with the table. The grid has no columns —
    // it is outlines, and names are the thing it deliberately hides (owner, 2026-10-11).
    if (rankView && !this.region) {
      const glyphs = document.createElement('div');
      glyphs.className = 'explore-glyphs';   // grouped, so a wrap cannot split them
      glyphs.append(
        this._glyph('✏️', 'Shapes', this.showOutlines,
          'Show each country\'s outline beside its name',
          () => { this.showOutlines = !this.showOutlines; this._render(); }),
        this._glyph('🔤', 'Aliases', this.showAliases,
          'Show the other names each country is accepted under when typing',
          () => { this.showAliases = !this.showAliases; this._render(); }),
      );
      bar.appendChild(glyphs);
    }

    // Coverage only: the whole point of this view is finding what is missing, and at
    // 251 rows x 17 columns that is about a tenth of the table (TODOS #70).
    if (this.view === 'coverage') {
      bar.appendChild(this._pill('🕳️ Gaps only', this.gapsOnly,
        'Hide the entities with nothing missing, and the columns with no gaps at all',
        () => { this.gapsOnly = !this.gapsOnly; this._render(); }));
    }

    if (pooled && !this.region) {
      bar.appendChild(this._pill('🏝️ Territories', getExploreTerritories(),
        'Include small dependent/autonomous territories here. The games keep their own setting.',
        () => { setExploreTerritories(!getExploreTerritories()); this._render(); }));
    }

    if (rankView && !this.region && allows(this.datasetId, 'rank')) {
      const playBtn = document.createElement('button');
      playBtn.className = 'btn btn-accent explore-play';
      playBtn.textContent = 'Rank this →';
      playBtn.title = 'Play the line game with this dataset';
      playBtn.addEventListener('click', () => this.onPlayDataset(this.datasetId));
      bar.appendChild(playBtn);
    }

    return bar;
  }

  // Rankings. With the outline column on and the order set to a land-area metric this
  // *is* the old Shapes table, which is why that view no longer exists (owner,
  // 2026-10-11).
  _renderList() {
    const list = this._listEl;
    if (!list) return;
    this._shapeObserver?.disconnect();
    list.innerHTML = '';

    const ds = getDataset(this.datasetId);
    const rows = this._ordered(
      getEntries(this.datasetId, { continent: this.continent, ...this._pool() })
        .filter((e) => inCountryPool(e.code, this._pool())),
      (e) => e.value,
    );

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = `${ds.name} — ${ds.blurb}${this.continent ? ` · ${this.continent}` : ''} · ${rows.length} countries`;
    list.appendChild(blurb);

    if (this.showOutlines) this._shapeObserver = this._outlineObserver(list, THUMB_SIZE);

    rows.forEach((e, i) => {
      const row = document.createElement('div');
      row.className = 'explore-row is-clickable' + (this.showOutlines ? ' has-outline' : '');

      const rank = document.createElement('span');
      rank.className = 'explore-rank';
      rank.textContent = i + 1;
      row.appendChild(rank);

      if (this.showOutlines) row.appendChild(this._outlineCanvas(e.code, THUMB_SIZE));

      const img = document.createElement('img');
      img.className = 'rank-flag';
      img.src = flagUrl(e.code, 'w40');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; });

      const name = document.createElement('span');
      name.className = 'explore-name';
      name.textContent = e.name;
      // Beside the name, dim, on the same line: an extra row per country turned a
      // ranking into a wall, and a country with none simply says nothing.
      if (this.showAliases) {
        const aliases = getAliases(e.code);
        if (aliases.length) {
          const also = document.createElement('span');
          also.className = 'explore-aliases';
          also.textContent = aliases.join(', ');
          name.appendChild(also);
        }
      }

      const val = document.createElement('span');
      val.className = 'explore-value';
      val.textContent = e.value == null ? '—' : formatValue(ds.format, e.value);
      if (ds.id === 'borders') markBorders(val, e.code, getExploreTerritories());

      row.append(img, name, val);
      if (ds.id !== 'borders') row.title = `View ${e.name}`;
      row.addEventListener('click', () => openPanel(e.code));
      list.appendChild(row);
    });
  }

  // 250 canvases are too many to draw up front, so each waits until it is nearly on
  // screen. Torn down by _render().
  _outlineObserver(root, size) {
    return new IntersectionObserver((entries, obs) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        obs.unobserve(entry.target);
        drawSilhouette(entry.target, entry.target.dataset.code, entry.target._entity,
          { size, pad: size > 60 ? 6 : 3 });
      }
    }, { root, rootMargin: '300px' });
  }

  _outlineCanvas(code, size) {
    const canvas = document.createElement('canvas');
    canvas.className = 'shape-thumb';
    canvas.dataset.code = code;
    canvas._entity = getEntity(code);
    this._shapeObserver?.observe(canvas);
    return canvas;
  }

  // Outlines and nothing else: no name, no flag, no figure. Hover names one, press
  // opens it (TODOS #61). Ordering is the same list every other view offers.
  _renderShapes() {
    const list = this._listEl;
    if (!list) return;
    this._shapeObserver?.disconnect();
    list.innerHTML = '';

    const ds = getDataset(this.datasetId);
    const rows = this._ordered(
      getEntitiesList().filter((e) => inCountryPool(e, this._pool())
        && (!this.continent || e.continent === this.continent)),
      (e) => (ds ? valuesFor(ds, getExploreTerritories())[e.code] : null) ?? null,
    );

    const missing = rows.filter((e) => e.hasGeometry === false).length;
    const orderLabel = ORDERS.find((o) => o.id === this.order).label;
    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = `${rows.length} outlines${this.continent ? ` · ${this.continent}` : ''}`
      + (missing ? ` · ${missing} with no geometry` : '')
      + ` · ${this.order === 'hi' || this.order === 'lo' ? `${ds.name}, ${orderLabel}` : orderLabel}`
      + ' · hover to name one, press to open it';
    list.appendChild(blurb);

    this._shapeObserver = this._outlineObserver(list, GRID_THUMB_SIZE);

    const wrap = document.createElement('div');
    wrap.className = 'shape-grid';
    for (const e of rows) {
      const tile = document.createElement('div');
      tile.className = 'shape-tile';
      tile.tabIndex = 0;
      tile.setAttribute('role', 'button');
      tile.setAttribute('aria-label', e.name);
      const name = document.createElement('span');
      name.className = 'shape-tile-name';
      name.textContent = e.name;
      tile.append(this._outlineCanvas(e.code, GRID_THUMB_SIZE), name);
      const open = () => openPanel(e.code);
      tile.addEventListener('click', open);
      tile.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); }
      });
      wrap.appendChild(tile);
    }
    list.appendChild(wrap);
  }

  // The Colors column used to be a tick, which stopped meaning anything once every
  // entity had colours (TODOS #55). It shows the curated colours themselves now, and
  // checks them against the entity's own flag image — the question worth asking is no
  // longer "are there any" but "are they right", and a wrong one is scored against in
  // both colour quizzes.
  //
  // The check reads the image, so it runs only when the row is actually on screen and
  // never blocks the table. A row that has not been checked yet simply shows its
  // swatches: absence of a warning is not a claim.
  // The score a perfect drawing of this country gets. 100 is the only right answer; the
  // breakdown on hover says which term fell short (TODOS #73).
  _ceilingCell(e) {
    const td = document.createElement('td');
    td.className = 'cov-cell cov-ceiling';
    if (this._ceilings === undefined) {
      td.classList.add('cov-explained');
      td.textContent = '…';
      td.title = 'Still working out what a perfect drawing scores.';
      return td;
    }
    const c = ceilingByCode(this._ceilings, e.code);
    if (!c) {
      td.classList.add('cov-explained');
      td.textContent = '–';
      td.title = 'No detailed outline, so this country is not scored against one.';
      return td;
    }
    td.textContent = String(c.total);
    td.classList.add(c.total >= 100 ? 'ok' : 'no');
    td.title = `A perfect drawing of ${c.name} scores ${c.total}: `
      + `shape ${c.shape}, size ${c.size}, placement ${c.placement}. `
      + `Its outline covers ${c.ink} of the 6400 comparison cells.`;
    return td;
  }

  // The emblem itself, not a tick — the point of the column is seeing whether the
  // image Wikidata named is actually this country's arms (TODOS #31).
  _emblemCell(e) {
    const td = document.createElement('td');
    td.className = 'cov-cell cov-emblem';
    td.dataset.hoverZoom = '';
    const url = emblemUrl(e.code, 80);
    if (!url) {
      td.classList.add('no');
      td.textContent = '\u2717';
      td.title = 'Wikidata has no coat of arms (P94) for this entity.';
      return td;
    }
    const img = document.createElement('img');
    img.src = url;
    img.loading = 'lazy';
    img.alt = '';
    img.title = emblemFile(e.code);
    img.addEventListener('error', () => {
      td.classList.add('no');
      td.textContent = '\u26a0';
      td.title = `Commons has no file called ${emblemFile(e.code)}`;
    });
    td.appendChild(img);
    return td;
  }

  _colorsCell(e) {
    const td = document.createElement('td');
    td.className = 'cov-cell cov-colors';
    const colors = getFlagColors(e.code);
    if (!colors || !colors.length) {
      td.classList.add('no');
      td.textContent = '✗';
      return td;
    }
    for (const c of colors) {
      const sw = document.createElement('span');
      sw.className = 'cov-swatch';
      sw.style.background = c;
      sw.title = c;
      td.appendChild(sw);
    }
    this._colorChecks.observe(td);
    td._checkColors = async () => {
      let found;
      try { found = await readFlagColors(flagUrl(e.code, 'w320')); }
      catch { return; }   // no image to check against: say nothing rather than warn
      const missing = missingFromImage(colors, found);
      if (!missing.length) return;
      for (const sw of td.querySelectorAll('.cov-swatch')) {
        if (missing.includes(sw.title)) sw.classList.add('cov-swatch--missing');
      }
      const warn = document.createElement('span');
      warn.className = 'cov-colors-warn';
      // Say which colour and why, rather than leaving a glyph to be decoded by hover.
      warn.textContent = `⚠ ${missing.length === 1 ? 'not in flag' : missing.length + ' not in flag'}`;
      warn.title = `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not in this flag's image. `
        + 'The ringed swatch is the one in question. Either the curated value is wrong, or it is a '
        + 'detail too small for the reader to see — judge against the flag, which is what players see.';
      td.appendChild(warn);
    };
    return td;
  }

  // Integrity checks, above the table rather than on a page outside the app (owner,
  // 2026-10-11). These are whole-dataset questions — "does every key in flags.json
  // resolve", "do the religion percentages add up" — so they do not fit a per-row column
  // the way the flag colours did, and they belong where someone is already looking at
  // the data rather than somewhere they have to remember to go (TODOS #71).
  //
  // Collapsed to a single line unless something wants attention, because a wall of green
  // ticks above the table is noise that pushes the table off the screen.
  _healthStrip() {
    const wrap = document.createElement('div');
    wrap.className = 'cov-health';
    let checks;
    try {
      const counts = { ...liveCounts() };
      for (const r of this._regions || []) counts[`data/regions/${r.parent}.json`] = r.regions.length;
      checks = runDataChecks({ ...getRawData(), sources: sourcesRaw(), counts, regions: this._regions });
    } catch (err) {
      wrap.textContent = `Integrity checks could not run: ${err.message}`;
      return wrap;
    }
    // Skipped while the ceilings are still computing, rather than briefly reporting
    // a failure to run that is really just a fetch in flight.
    if (this._ceilings !== undefined) checks = [...checks, ...runScoringChecks(this._ceilings)];
    const bad = checks.filter((c) => c.state !== 'pass');

    const head = document.createElement('button');
    head.className = 'cov-health-head';
    head.textContent = bad.length
      ? `\u26a0 ${checks.length - bad.length} of ${checks.length} integrity checks pass \u2014 ${bad.length} to look at`
      : `\u2713 all ${checks.length} integrity checks pass`;
    head.setAttribute('aria-expanded', String(this.healthOpen));
    head.addEventListener('click', () => { this.healthOpen = !this.healthOpen; this._render(); });
    wrap.appendChild(head);

    if (!this.healthOpen) return wrap;

    for (const c of checks) {
      const row = document.createElement('div');
      row.className = 'cov-check';
      const chip = document.createElement('span');
      chip.className = 'cov-check-chip';
      chip.dataset.state = c.state;
      chip.textContent = { pass: 'pass', look: 'look', fail: 'fail' }[c.state];
      const body = document.createElement('div');
      const mk = (cls, text) => {
        const d = document.createElement('div');
        d.className = cls; d.textContent = text; return d;
      };
      body.appendChild(mk('cov-check-what', c.what));
      body.appendChild(mk('cov-check-detail', c.detail));
      if (c.codes?.length) {
        const list = c.codes.length > 20 ? `${c.codes.slice(0, 20).join(' \u00b7 ')} … +${c.codes.length - 20} more` : c.codes.join(' \u00b7 ');
        body.appendChild(mk('cov-check-codes', list));
      }
      row.append(chip, body);
      wrap.appendChild(row);
    }
    return wrap;
  }

  // What a perfect drawing scores, per country (TODOS #73). Only Coverage shows it, and
  // it reads every country's detailed outline — so it is fetched on first sight of this
  // board rather than in loadData(), where it made Rankings, Map and Shapes wait for
  // something none of them draw. The board renders immediately and redraws when it
  // lands; a failure leaves the checks saying they could not run.
  // The state files are only needed for the Coverage checks, so only Coverage loads them.
  _ensureRegions() {
    if (this._regions !== undefined || this._regionsPending) return;
    this._regionsPending = true;
    Promise.all(REGION_SETS.map((r) => loadRegions(r.id)))
      .catch(() => null)
      .then((sets) => {
        this._regions = sets;
        this._regionsPending = false;
        if (this.view === 'coverage') this._render();
      });
  }

  _ensureCeilings() {
    if (this._ceilings !== undefined || this._ceilingsPending) return;
    this._ceilingsPending = true;
    scoreCeilings()
      .catch((err) => { console.error('score ceilings failed', err); return null; })
      .then((rows) => {
        this._ceilings = rows;
        this._ceilingsPending = false;
        if (this.view === 'coverage') this._render();
      });
  }

  // Every World Heritage site as a photo tile, famous first (TODOS #46). The continent
  // filter the other views use applies here too; a transboundary site is shown once,
  // under no single owner, so the wall is 1273 sites rather than 1378 country entries.
  _renderHeritage() {
    const list = this._listEl;
    if (!list) return;
    list.innerHTML = '';

    let sites = allSites();
    if (!getExploreTerritories()) sites = sites.filter((s) => !getEntity(s.code)?.optional);
    if (this.continent) sites = sites.filter((s) => getEntity(s.code)?.continent === this.continent);

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = `${sites.length} UNESCO World Heritage sites`
      + `${this.continent ? ` in ${this.continent}` : ''} · ordered by how many Wikipedia `
      + 'languages cover them, and #N is that position — UNESCO does not rank its sites · '
      + 'press one for its country';
    list.appendChild(blurb);

    if (!sites.length) {
      list.appendChild(Object.assign(document.createElement('div'),
        { className: 'explore-blurb', textContent: 'No sites in this selection.' }));
      return;
    }

    const wall = document.createElement('div');
    wall.className = 'whs-wall';
    for (const site of sites) {
      const tile = siteCard(site, { tile: true, flag: getEntity(site.code)?.name });
      tile.addEventListener('click', () => openPanel(site.code));
      wall.appendChild(tile);
    }
    list.appendChild(wall);
  }

  // One language at a time: where it is spoken and by what share, how it says thank
  // you, and the In Their Own Words cards written in it.
  async _renderLanguages() {
    const list = this._listEl;
    const [{ languages, thanks }, native] = await Promise.all([loadLanguages(), loadNative()]);
    if (this._listEl !== list) return;
    const territories = getExploreTerritories();
    const shown = (c) => (territories || !c.territory)
      && (!this.continent || getEntity(c.code)?.continent === this.continent);
    const codes = Object.keys(languages).filter((l) => languages[l].countries.some(shown))
      .sort((a, b) => languages[b].speakers - languages[a].speakers);
    if (!codes.length) { list.textContent = 'No language data.'; return; }
    if (!codes.includes(this.lang)) this.lang = codes[0];

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = `${codes.length} languages, each spoken by at least 1% of some country (Unicode CLDR). `
      + 'Shares overlap, because most people speak more than one; speakers is share × population, summed. '
      + '"Thank you" from Wiktionary, with how to say it where the script is not Latin.';
    list.appendChild(blurb);

    const wrap = document.createElement('div');
    wrap.className = 'lang-view';
    const side = document.createElement('div');
    side.className = 'lang-side';
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Find a language…';
    search.className = 'lang-search';
    const items = document.createElement('div');
    items.className = 'lang-items';
    const fmt = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${Math.round(n / 1e6)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${n}`);
    const buttons = codes.map((l) => {
      const L = languages[l];
      const b = document.createElement('button');
      b.className = 'lang-item' + (l === this.lang ? ' is-active' : '');
      b.dataset.lang = l;
      b.dataset.search = `${L.en} ${L.own || ''} ${l}`.toLowerCase();
      b.innerHTML = '<span class="lang-item-name"></span><span class="lang-item-own"></span><span class="lang-item-n"></span>';
      b.children[0].textContent = L.en;
      b.children[1].textContent = L.own && L.own.toLowerCase() !== L.en.toLowerCase() ? L.own : '';
      b.children[1].lang = l.replace(/_/g, '-');
      b.children[2].textContent = fmt(L.speakers);
      b.addEventListener('click', () => {
        this.lang = l;
        buttons.forEach((x) => x.classList.toggle('is-active', x === b));
        this._langDetail(detail, l, languages[l], thanks[l], native, shown);
        this.onState?.({ about: false, view: this.view, metric: this.datasetId, continent: this.continent, lang: l });
      });
      items.appendChild(b);
      return b;
    });
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      for (const b of buttons) b.hidden = !!q && !b.dataset.search.includes(q);
    });
    side.append(search, items);
    const detail = document.createElement('div');
    detail.className = 'lang-detail';
    wrap.append(side, detail);
    list.appendChild(wrap);
    this._langDetail(detail, this.lang, languages[this.lang], thanks[this.lang], native, shown);
    buttons.find((b) => b.dataset.lang === this.lang)?.scrollIntoView({ block: 'nearest' });
  }

  _langDetail(detail, code, L, thank, native, shown) {
    const tag = code.replace(/_/g, '-');
    const el = (t, cls, text) => { const e = document.createElement(t); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    detail.innerHTML = '';
    const head = el('div', 'lang-head');
    const own = el('div', 'lang-own', L.own || L.en);
    own.lang = tag; own.dir = 'auto';
    head.append(own);
    if (L.own && L.own !== L.en) head.append(el('div', 'lang-en', L.en));
    const countries = L.countries.filter(shown);
    head.append(el('div', 'lang-meta', [`about ${L.speakers >= 1e6 ? `${Math.round(L.speakers / 1e6)} million` : `${Math.round(L.speakers / 1e3)} thousand`} speakers`,
      `${countries.length} ${countries.length === 1 ? 'country' : 'countries'}`, L.script ? `script: ${L.script}` : null].filter(Boolean).join(' · ')));
    detail.append(head);

    const phrase = el('div', 'lang-phrase');
    phrase.append(el('div', 'lang-phrase-label', 'Thank you'));
    if (thank) {
      const t = el('div', 'lang-phrase-text', thank.text);
      t.lang = tag; t.dir = 'auto';
      phrase.append(t);
      if (thank.roman) phrase.append(el('div', 'lang-phrase-roman', thank.roman));
    } else phrase.append(el('div', 'lang-phrase-roman', code === 'en' ? 'Thank you' : 'Not in Wiktionary\'s list yet'));
    detail.append(phrase);

    detail.append(el('h3', 'lang-h', 'Spoken in'));
    const table = el('div', 'lang-countries');
    for (const c of countries) {
      const row = el('button', 'lang-country');
      const img = el('img', 'lang-flag');
      img.src = flagUrl(c.code, 'w40'); img.alt = ''; img.loading = 'lazy';
      const bar = el('span', 'lang-bar');
      const fill = el('span', 'lang-bar-fill');
      fill.style.width = `${Math.min(100, c.pct)}%`;
      bar.append(fill);
      row.append(img, el('span', 'lang-country-name', getEntity(c.code)?.name || c.code), bar,
        el('span', 'lang-pct', `${c.pct}%`), el('span', 'lang-official', c.official || ''));
      row.addEventListener('click', () => openPanel(c.code));
      table.append(row);
    }
    detail.append(table);

    const cards = Object.entries(native).filter(([c, n]) => n.lang === code && shown({ code: c, territory: getEntity(c)?.type !== 'sovereign' }));
    if (cards.length) {
      detail.append(el('h3', 'lang-h', `In Their Own Words cards in ${L.en}`));
      const grid = el('div', 'lang-cards');
      for (const [c, n] of cards) {
        const card = el('button', 'lang-card');
        const line = (nat, en) => {
          const d = el('div', 'lang-card-line');
          const a = el('span', 'lang-card-native', nat); a.lang = tag; a.dir = 'auto';
          d.append(a);
          if (en && en !== nat) d.append(el('span', 'lang-card-en', en));
          return d;
        };
        card.append(line(n.name.native, getEntity(c)?.name), line(n.city.native, n.city.en), line(n.person.native, n.person.en));
        card.addEventListener('click', () => openPanel(c));
        grid.append(card);
      }
      detail.append(grid);
    }
  }

  // In Their Own Words, country by country: the three clues as the card shows them, and
  // who the person pick beat. The picks are automatic, so this is where a bad one gets
  // spotted; the fix goes in data/native-overrides.json.
  async _renderNative() {
    const list = this._listEl;
    const native = await loadNative();
    if (this._listEl !== list) return;
    const pooled = (code) => inCountryPool(code, { territories: getExploreTerritories() })
      && (!this.continent || getEntity(code)?.continent === this.continent);
    const codes = Object.keys(native).filter(pooled)
      .sort((a, b) => (getEntity(a)?.name || a).localeCompare(getEntity(b)?.name || b));
    const missing = getEntitiesList().filter((e) => e.type === 'sovereign' && !native[e.code] && pooled(e.code));
    const overridden = codes.filter((c) => native[c].person.override || native[c].city.override).length;

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = `${codes.length} countries · each in its most-spoken official language · `
      + 'the person is whoever born there has the most Wikipedia language editions, '
      + 'minus the exclusion list'
      + (overridden ? ` · ${overridden} picked by hand` : '')
      + (missing.length ? ` · left out: ${missing.map((e) => e.name).join(', ')}` : '');
    list.appendChild(blurb);
    const legend = document.createElement('div');
    legend.className = 'explore-blurb cov-legend';
    legend.textContent = 'To change a pick, add the country to data/native-overrides.json '
      + '(people, cities or exclude) and run npm run build:native. '
      + '"Next down" is who would be picked instead; struck-through ones are excluded.';
    list.appendChild(legend);

    const table = document.createElement('table');
    table.className = 'coverage-table sources-table native-table';
    const htr = table.createTHead().insertRow();
    for (const h of ['Country', 'Own name · thank you', 'Largest city', 'Famous person', 'Next down']) {
      const th = document.createElement('th');
      th.textContent = h;
      htr.appendChild(th);
    }
    const tbody = table.createTBody();
    const two = (cell, nat, en, lang, note) => {
      const a = document.createElement('div');
      a.className = 'native-cell-native';
      a.textContent = nat;
      if (lang) { a.lang = lang; a.dir = 'auto'; }
      const b = document.createElement('div');
      b.className = 'native-cell-en';
      b.textContent = [en !== nat ? en : null, note].filter(Boolean).join(' · ');
      cell.append(a, b);
    };
    for (const code of codes) {
      const n = native[code];
      const lang = n.lang.replace(/_/g, '-');
      const tr = tbody.insertRow();
      tr.className = 'native-row';
      tr.addEventListener('click', () => openPanel(code));
      two(tr.insertCell(), getEntity(code)?.name || code, n.lang, null, null);
      two(tr.insertCell(), n.name.native, null, lang,
        [n.thanks ? `“${n.thanks}”` : null,
          nameGivesAway(n.name.native, getEntity(code)?.name || '') ? 'never asked: same as English' : null].filter(Boolean).join(' · '));
      two(tr.insertCell(), n.city.native, n.city.en, lang,
        [n.city.pop ? `${(n.city.pop / 1e6).toFixed(n.city.pop < 1e6 ? 2 : 1)}M` : null,
          n.city.override ? `by hand: ${n.city.override}` : null, n.city.fallback ? 'not in its own script' : null].filter(Boolean).join(' · '));
      two(tr.insertCell(), n.person.native, n.person.en, lang,
        [n.person.fame ? `${n.person.fame} languages` : null,
          n.person.override ? `by hand${typeof n.person.override === 'string' ? `: ${n.person.override}` : ''}` : null,
          n.person.fallback ? 'not in its own script' : null].filter(Boolean).join(' · '));
      const next = tr.insertCell();
      next.className = 'native-next';
      for (const c of n.candidates.filter((x) => x.qid !== n.person.qid)) {
        const s = document.createElement('span');
        s.className = 'native-cand' + (c.excluded ? ' is-excluded' : '');
        s.textContent = `${c.en || c.qid} ${c.fame}`;
        s.title = c.excluded ? `${c.qid} · excluded: ${c.excluded}` : c.qid;
        next.appendChild(s);
      }
    }
    list.appendChild(table);
  }

  // Generated quiz questions, re-checked against their rules from the raw data
  // (js/quiz/audit.js). Rows that break a rule sort first; zero of them is the normal
  // state, so the count in the blurb is the thing to read.
  async _renderQuizAudit() {
    const list = this._listEl;
    const [{ relations }, emblems, outlines, masks, native, borders] = await Promise.all([
      loadRelations(), loadEmblems(), loadWorldOutlines(), loadShapeMasks().catch(() => null), loadNative(), loadBorders(),
    ]);
    const { datasets, entities, attributes, flags } = getRawData();
    if (this._listEl !== list) return;   // re-rendered while those loaded
    const raw = { datasets, entities, attributes, relations: relations || {}, emblems, flags, masks, native, borders, geo: geoSummary(outlines) };
    const rows = auditRows(raw, { seeds: 12 });
    const bad = rows.filter((r) => r.violation).length;

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb quiz-audit-summary';
    blurb.textContent = `${rows.length} generated questions checked · ${bad} break a rule`;
    blurb.classList.toggle('has-violations', bad > 0);
    list.appendChild(blurb);

    const table = document.createElement('table');
    table.className = 'coverage-table sources-table quiz-audit-table';
    const htr = table.createTHead().insertRow();
    const HEADS = [
      ['Type', 'Which kind of question generated it'],
      ['Band', 'The difficulty it was asked for: gentle, easy, medium or hard'],
      ['Question', 'What the player reads'],
      ['Answer', 'The right answer'],
      ['Figures', 'The real numbers behind it'],
      ['Difficulty', 'What put it in its band. "2.35× apart": right answer vs the closest wrong one. '
        + '"57 yrs apart": the two earliest. "leads by 12 pts": top trade partner over the next. '
        + '"12° apart": northernmost points. "fame #34": how well known the country is (#1 = most).'],
      ['Rule broken', 'Empty when the question is fine; otherwise the rule it breaks'],
    ];
    for (const [h, tip] of HEADS) {
      const th = document.createElement('th');
      th.textContent = h;
      th.title = tip;
      th.className = 'has-tip';
      htr.appendChild(th);
    }
    const tbody = table.createTBody();
    for (const r of rows) {
      const tr = tbody.insertRow();
      if (r.violation) tr.classList.add('incomplete');
      const m = measureLabel(r.type, r.measure);
      for (const v of [r.type, r.band, r.prompt, r.answer, r.reveal, m, r.violation || '']) tr.insertCell().textContent = v ?? '';
    }
    list.appendChild(table);
    if (masks) this._renderPixelAudit(list, raw);
  }

  // Guess the Shape's pixel grids, every country at both sizes. Red: too few cells to
  // play at that size, so the level leaves it out. Amber: half-covered cells lost the
  // shape, so a looser threshold drew it. Those sort first.
  _renderPixelAudit(list, raw) {
    const rows = pixelAudit(raw);
    const out = rows.filter((r) => r.worst === 2).length;
    const loose = rows.filter((r) => r.worst === 1).length;
    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb quiz-audit-summary pixel-audit-summary';
    blurb.id = 'pixel-audit';
    blurb.textContent = `Guess the Shape pixels · ${rows.length} countries · ${loose} drawn with a looser fill · ${out} too small for a level`;
    list.appendChild(blurb);
    const grid = document.createElement('div');
    grid.className = 'pixel-audit';
    for (const r of rows) {
      const tile = document.createElement('div');
      tile.className = 'pixel-audit-tile' + (r.worst === 2 ? ' is-out' : r.worst === 1 ? ' is-fallback' : '');
      tile.dataset.code = r.code;
      const name = document.createElement('span');
      name.className = 'pixel-audit-name';
      name.textContent = `${r.name} · #${r.fame}`;
      const pair = document.createElement('div');
      pair.className = 'pixel-audit-pair';
      const notes = [];
      for (const [n, g] of Object.entries(r.grids).sort((a, b) => b[0] - a[0])) {
        const cv = document.createElement('canvas');
        drawPixelGrid(cv, g.cells, Number(n), { size: 64 });
        pair.appendChild(cv);
        if (g.degenerate) notes.push(`${n}: out (${g.filled} cells)`);
        else if (g.fallback) notes.push(`${n}: fill ≥ ${g.threshold < 0.1 ? 'any' : g.threshold}`);
      }
      const note = document.createElement('span');
      note.className = 'pixel-audit-note';
      note.textContent = notes.join(' · ') || '\u00a0';
      tile.append(name, pair, note);
      grid.appendChild(tile);
    }
    list.appendChild(grid);
  }

  // Every third party the app takes data from (TODOS #79). This is the answer to "where
  // did this number come from" and to "what are we obliged to attribute", in one table.
  // Nothing here is written by hand — data/sources.json is generated from the same
  // registry the build scripts fetch with.
  _renderSources() {
    const list = this._listEl;
    const sources = allSources();
    const built = sources.filter((s) => !s.runtime);
    const live = sources.filter((s) => s.runtime);
    const stale = built.filter(isStale);

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = `${sources.length} sources · ${built.length} built into the repo, `
      + `${live.length} hotlinked as the page renders`
      + (stale.length ? ` · ${stale.length} not refreshed in over a year` : '');
    list.appendChild(blurb);

    const legend = document.createElement('div');
    legend.className = 'explore-blurb cov-legend';
    legend.textContent = 'Retrieved = when the data file was last committed, not when the '
      + 'source last published — the figures themselves carry their own year. '
      + `Anything over ${Math.round(STALE_DAYS / 365)} year old is flagged. `
      + 'Live = hotlinked by the browser as the page renders, so there is nothing to refresh.';
    legend.appendChild(document.createTextNode(' '));
    const note = document.createElement('a');
    note.href = 'https://github.com/Lolispo/geo-draw-the-world/blob/main/DATA-LICENSES.md';
    note.target = '_blank';
    note.rel = 'noopener';
    note.textContent = 'What each licence requires →';
    legend.appendChild(note);
    list.appendChild(legend);

    const table = document.createElement('table');
    table.className = 'coverage-table sources-table';
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of ['Source', 'What it gives us', 'Licence', 'Covers', 'Retrieved']) {
      const th = document.createElement('th');
      th.textContent = h;
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const s of [...built, ...live]) {
      const tr = document.createElement('tr');
      if (isStale(s)) tr.classList.add('incomplete');

      const nameTd = document.createElement('td');
      nameTd.className = 'src-name';
      const link = document.createElement('a');
      link.href = s.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = s.label;
      nameTd.appendChild(link);
      // The endpoint is the fact that lets someone check a figure themselves.
      const ep = document.createElement('div');
      ep.className = 'src-endpoint';
      ep.textContent = s.endpoint;
      ep.title = s.endpoint;
      nameTd.appendChild(ep);

      const whatTd = document.createElement('td');
      whatTd.className = 'src-what';
      whatTd.textContent = s.provides;
      if (s.datasets?.length) {
        const chips = document.createElement('div');
        chips.className = 'src-metrics';
        for (const d of s.datasets) {
          const chip = document.createElement('span');
          chip.className = 'src-metric';
          chip.textContent = d.name;
          chips.appendChild(chip);
        }
        whatTd.appendChild(chips);
      }

      const licTd = document.createElement('td');
      licTd.className = 'src-license';
      if (s.licenseUrl) {
        const a = document.createElement('a');
        a.href = s.licenseUrl;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = s.license;
        licTd.appendChild(a);
      } else {
        licTd.textContent = s.license;
      }

      const coversTd = document.createElement('td');
      coversTd.className = 'src-covers';
      coversTd.textContent = s.covers != null ? String(s.covers) : '—';
      if (s.files?.length) coversTd.title = s.files.map((f) => `${f.path} — ${f.covers ?? '?'} entities`).join('\n');

      const whenTd = document.createElement('td');
      whenTd.className = 'src-when' + (isStale(s) ? ' is-stale' : '');
      whenTd.textContent = formatAge(s);
      if (s.retrieved) whenTd.title = s.retrieved.slice(0, 10);
      else if (s.runtime) whenTd.title = `Hotlinked by ${s.usedBy} as the page renders`;

      tr.append(nameTd, whatTd, licTd, coversTd, whenTd);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    list.appendChild(table);
  }

  _renderCoverage() {
    const list = this._listEl;
    if (!list) return;
    this._ensureCeilings();
    this._ensureRegions();
    list.innerHTML = '';

    const metrics = getMetricMeta();
    const shortLabel = {
      'gdp-nominal': 'GDP', 'population': 'Pop', 'gdp-per-capita': 'GDP/cap',
      'land-area': 'Area', 'life-expectancy': 'Life', 'exports': 'Exp', 'urbanization': 'Urb', 'borders': 'Borders',
    };
    // One description per column, so the header, the completeness maths and the cell all
    // read the same definition instead of three parallel lists drifting apart.
    const COLS = [
      { key: 'hasGeometry', label: 'Geo', has: (e) => e.hasGeometry },
      { key: 'hasFlagImage', label: 'Flag', has: (e) => e.hasFlagImage },
      { key: 'hasFlag', label: 'Colors', has: (e) => e.hasFlag, cell: (e) => this._colorsCell(e) },
      {
        key: 'hasEmblem', label: 'Arms', has: (e) => !!emblemFile(e.code),
        cell: (e) => this._emblemCell(e),
      },
      { key: 'hasCapital', label: 'Cap', has: (e) => e.hasCapital },
      { key: 'hasReligion', label: 'Rel', has: (e) => e.hasReligion },
      {
        // TODOS #30. A dependency's trade is counted in its sovereign's figures, so the
        // Factbook publishes none of its own — that is the source being right, not a gap
        // anyone can close.
        key: 'hasTrade', label: 'Trade', has: (e) => hasTrade(e.code),
        explained: (e) => (e.sovereign ? `trade is reported by ${e.sovereign}` : null),
      },
      {
        key: 'drawCeiling', label: 'Draw',
        has: (e) => !this._ceilings || (ceilingByCode(this._ceilings, e.code)?.total ?? 100) >= 100,
        explained: (e) => (this._ceilings && !ceilingByCode(this._ceilings, e.code)
          ? 'no detailed outline, so it is not drawn against one' : null),
        cell: (e) => this._ceilingCell(e),
      },
      ...metrics.map((m) => ({
        key: m.id, label: shortLabel[m.id] || m.name, has: (e) => !!e.metrics[m.id],
        // A gap the source explains is not a gap anyone can act on, so it does not
        // count as one — otherwise the gap view fills with 439 rows of "the World Bank
        // does not publish this" and stops being worth opening (TODOS #70).
        explained: (e) => (e.metrics[m.id] ? null : getKnownGap(m.id, e.code)),
      })),
    ];

    let ents = getEntitiesList();
    if (!getExploreTerritories()) ents = ents.filter((e) => !e.optional);
    if (this.continent) ents = ents.filter((e) => e.continent === this.continent);

    const open = (c, e) => !c.has(e) && !c.explained?.(e);
    const missingCount = (e) => COLS.reduce((n, c) => n + (open(c, e) ? 1 : 0), 0);
    const aggregates = ents.filter((e) => e.type === 'aggregate').length;
    const totalRows = ents.length;
    const complete = ents.filter((e) => missingCount(e) === 0).length;

    // Gap mode drops what has nothing to say: entities with no gaps, and columns with no
    // gap anywhere in the current selection. Both are measured over the rows actually in
    // view, so narrowing by continent narrows the columns with it.
    let cols = COLS;
    if (this.gapsOnly) {
      // Aggregates go first. `jg` Channel Islands is Jersey + Guernsey summed, already
      // excluded from every pool in the app, and it has no geometry, flag or colours
      // because it is not a place — counting that as a gap kept three complete columns
      // on screen for one row nobody can act on.
      ents = ents.filter((e) => e.type !== 'aggregate' && missingCount(e) > 0);
      cols = COLS.filter((c) => ents.some((e) => open(c, e)));
    }

    const sorted = this.covSort && cols.find((c) => c.key === this.covSort.key);
    if (sorted) {
      const rank = (e) => (open(sorted, e) ? 0 : sorted.has(e) ? 2 : 1);   // open, explained, present
      ents = [...ents].sort((a, b) => (rank(a) - rank(b)) * this.covSort.dir
        || a.name.localeCompare(b.name));
    }

    const blurb = document.createElement('div');
    blurb.className = 'explore-blurb';
    blurb.textContent = this.gapsOnly
      ? `Gaps only${this.continent ? ` · ${this.continent}` : ''} · `
        + `${ents.length} of ${totalRows} entities · ${cols.length} of ${COLS.length} columns · `
        + `${complete} complete and ${aggregates} aggregate hidden`
      : `Coverage${this.continent ? ` · ${this.continent}` : ''} · ${totalRows} entities · `
        + `${complete} complete · ${totalRows - complete} incomplete · ${aggregates} aggregate`;
    list.appendChild(blurb);

    list.appendChild(this._healthStrip());

    const legend = document.createElement('div');
    legend.className = 'explore-blurb cov-legend';
    legend.textContent = '– = the source publishes no value, reason on hover — not counted as a gap · '
      + 'Click a column heading to sort its gaps to the top · '
      + 'Colors = the curated colors the color quizzes score against, checked against each '
      + 'flag image as you scroll — ⚠ means a color was not found in it · '
      + 'Draw = what a perfect drawing scores, run through the real scoring code — '
      + 'every country should read 100, and hovering one says which term fell short · '
      + 'Arms = the coat of arms Wikidata names for this entity, hotlinked from Commons; '
      + 'hover for the filename, \u26a0 means Commons has no such file';
    list.appendChild(legend);

    if (!ents.length) {
      const none = document.createElement('div');
      none.className = 'explore-blurb';
      none.textContent = 'Nothing missing here — every entity in this selection is complete.';
      list.appendChild(none);
      return;
    }

    const table = document.createElement('table');
    table.className = 'coverage-table';

    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of ['', 'Entity', 'Type']) {
      const th = document.createElement('th');
      th.textContent = h;
      htr.appendChild(th);
    }
    for (const col of cols) {
      const th = document.createElement('th');
      const active = this.covSort?.key === col.key;
      th.textContent = active ? `${col.label} ${this.covSort.dir === 1 ? '▲' : '▼'}` : col.label;
      th.className = 'is-sortable' + (active ? ' is-sorted' : '');
      th.title = `Sort by ${col.label} — gaps first`;
      th.addEventListener('click', () => {
        // First click brings the gaps up, which is what the click is nearly always for.
        this.covSort = { key: col.key, dir: active && this.covSort.dir === 1 ? -1 : 1 };
        this._render();
      });
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    const cell = (ok) => {
      const td = document.createElement('td');
      td.className = 'cov-cell ' + (ok ? 'ok' : 'no');
      td.textContent = ok ? '✓' : '✗';
      return td;
    };

    const tbody = document.createElement('tbody');
    for (const e of ents) {
      const tr = document.createElement('tr');
      if (missingCount(e) > 0) tr.classList.add('incomplete');
      if (e.type === 'aggregate') tr.classList.add('is-aggregate');
      tr.classList.add('is-clickable');
      tr.title = `View ${e.name}`;
      tr.addEventListener('click', () => openPanel(e.code));

      const flagTd = document.createElement('td');
      const img = document.createElement('img');
      img.className = 'rank-flag';
      img.src = flagUrl(e.code, 'w40');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => { img.style.visibility = 'hidden'; });
      flagTd.appendChild(img);

      const nameTd = document.createElement('td');
      nameTd.className = 'cov-name';
      nameTd.textContent = e.name;

      const typeTd = document.createElement('td');
      typeTd.className = 'cov-type';
      typeTd.textContent = e.type;

      tr.append(flagTd, nameTd, typeTd, ...cols.map((c) => {
        if (c.cell) return c.cell(e);
        const why = c.has(e) ? null : c.explained?.(e);
        if (!why) return cell(c.has(e));
        // Muted dash, not a cross: the figure is missing and that is understood.
        const td = document.createElement('td');
        td.className = 'cov-cell cov-explained';
        td.textContent = '\u2013';
        td.title = why;
        return td;
      }));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    list.appendChild(table);
  }
}
