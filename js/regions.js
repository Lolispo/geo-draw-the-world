// A country's first-level divisions (US states, Chinese provinces), each set its own
// file. They are kept out of the entity registry so no game's country pool sees them.
import { loadJson } from './load-json.js';

export const REGION_SETS = [
  { id: 'us', label: 'United States', noun: 'states' },
  { id: 'cn', label: 'China', noun: 'provinces' },
];
export const regionSet = (id) => REGION_SETS.find((r) => r.id === id) || null;

export const REGION_METRICS = [
  { id: 'population', name: 'Population', format: 'number-short', higherFirst: true,
    blurb: 'Total population, latest figure (Wikidata)' },
  { id: 'area', name: 'Area', format: 'area-km2', higherFirst: true,
    blurb: 'Total area in km², water included (Wikidata)' },
];
// A country metric carries over to the nearest one a region has.
export const regionMetricFor = (datasetId) => (/area/.test(datasetId) ? 'area' : 'population');

export const loadRegions = (id) => loadJson(`./data/regions/${id}.json`);
