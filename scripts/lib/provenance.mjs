// Every third party the app takes data from (TODOS #79).
//
// This is NOT documentation of the builds — it is their input. Each build imports the
// endpoint it fetches from out of this table, so a URL that goes stale breaks a build
// instead of quietly lying in the UI. That is the whole design: a registry nobody
// executes is a registry nobody notices has rotted.
//
// scripts/build-sources.mjs turns it into data/sources.json, adding the parts that must
// never be typed by hand — when each file was last retrieved, how many entities it
// covers — and refusing to write if anything here is incomplete.
//
// `writes`   the data files this source produces. Their git commit dates become the
//            "retrieved" dates, so they must be real paths.
// `runtime`  true for a host the browser calls directly (flag and emblem images).
//            Nothing is built from it, so it has no retrieval date; instead the
//            generator checks the JS still points at the host named here.

export const SOURCES = {
  'world-bank': {
    label: 'World Bank Open Data',
    url: 'https://data.worldbank.org',
    endpoint: 'https://api.worldbank.org/v2',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    provides: 'GDP, population, land area, life expectancy, exports and urbanization',
    writes: ['data/datasets.json'],
  },

  'oec': {
    label: 'OEC, the Observatory of Economic Complexity',
    url: 'https://oec.world',
    // Its open API over BACI (CEPII) product trade, one country and direction per call.
    endpoint: 'https://api-v2.oec.world/tesseract/data.jsonrecords',
    cube: 'trade_i_baci_a_22',
    license: 'OEC terms of use, credit required (data: BACI by CEPII, Etalab 2.0)',
    licenseUrl: 'https://oec.world/en/resources/terms',
    provides: 'what each country exports and imports, by product and by category, as shares of its goods trade',
    writes: ['data/trade-goods.json'],
  },

  'ember-owid': {
    label: 'Ember, via Our World in Data',
    url: 'https://ourworldindata.org/grapher/share-elec-by-source',
    endpoint: 'https://ourworldindata.org/grapher/share-elec-by-source.csv',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    provides: 'the share of electricity actually generated from each source',
    writes: ['data/electricity.json'],
  },

  'factbook': {
    label: 'CIA World Factbook',
    url: 'https://www.cia.gov/the-world-factbook/',
    // The JSON mirror, which is what the builds actually read — the Factbook site
    // itself publishes no API.
    endpoint: 'https://raw.githubusercontent.com/factbook/factbook.json/master',
    tree: 'https://api.github.com/repos/factbook/factbook.json/git/trees/master?recursive=1',
    license: 'Public domain',
    licenseUrl: 'https://www.cia.gov/the-world-factbook/about/copyright-and-contributors/',
    provides: 'capitals, religion, independence dates, trade partners and land borders',
    writes: ['data/attributes.json', 'data/relations.json', 'data/borders.json'],
  },

  'unesco-whc': {
    label: 'UNESCO World Heritage Centre',
    url: 'https://whc.unesco.org/en/list/',
    endpoint: 'https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/exports/csv',
    // Share-alike, and the one licence here with an obligation beyond credit: anything
    // derived from the List carries it too, which is why data/heritage.json is called
    // out separately from the MIT code in DATA-LICENSES.md. Taken from the dataset's
    // own API metadata, not from a code comment — the comment said 3.0 IGO and was wrong.
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    provides: 'the World Heritage List — every site, its category and its coordinates',
    writes: ['data/heritage.json'],
  },

  'wikidata': {
    label: 'Wikidata',
    url: 'https://www.wikidata.org',
    endpoint: 'https://query.wikidata.org/sparql',
    // The same data through QLever, for queries the Wikidata service times out on
    // (ranking every person by sitelinks).
    qlever: 'https://qlever.dev/api/wikidata',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    provides: 'coat-of-arms filenames, how many languages write about a heritage site, each country\'s famous person and native city and person names, and the population and area of US states and Chinese provinces',
    writes: ['data/emblems.json', 'data/native.json', 'data/regions/us.json', 'data/regions/cn.json'],
  },

  'cldr': {
    label: 'Unicode CLDR',
    url: 'https://cldr.unicode.org',
    // The npm packages of CLDR's JSON, pinned to one release so a rebuild is repeatable.
    endpoint: 'https://cdn.jsdelivr.net/npm',
    version: '46.0.0',
    license: 'Unicode License v3',
    licenseUrl: 'https://www.unicode.org/license.txt',
    provides: 'which languages each country speaks and by what share, each language\'s own name, and three-letter country codes',
    writes: ['data/native.json', 'data/languages.json', 'data/iso3.json'],
  },

  'wiktionary': {
    label: 'Wiktionary, via kaikki.org',
    url: 'https://en.wiktionary.org/wiki/thank_you',
    // kaikki.org's machine-readable extract of the English Wiktionary entry, which
    // carries its translation table as data.
    endpoint: 'https://kaikki.org/dictionary/English/meaning/t/th/thank%20you.jsonl',
    // Share-alike, like the heritage list, which is why "thank you" lives in its own file.
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    provides: '"thank you" in each language In Their Own Words shows',
    writes: ['data/thanks.json'],
  },

  'geonames': {
    label: 'GeoNames',
    url: 'https://www.geonames.org',
    endpoint: 'https://download.geonames.org/export/dump/cities15000.zip',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    provides: 'city populations, to find each country\'s largest city',
    writes: ['data/native.json'],
  },

  'geoboundaries': {
    label: 'geoBoundaries',
    url: 'https://www.geoboundaries.org',
    endpoint: 'https://github.com/wmgeolab/geoBoundaries/raw/main/releaseData/gbOpen',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    provides: 'the detailed country outlines the panel and the draw modes score against',
    writes: ['data/shapes'],
  },

  'natural-earth': {
    label: 'Natural Earth',
    url: 'https://www.naturalearthdata.com',
    endpoint: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson',
    license: 'Public domain',
    licenseUrl: 'https://www.naturalearthdata.com/about/terms-of-use/',
    provides: 'the world map geometry, the outlines geoBoundaries does not carry, and the US state and Chinese province outlines',
    writes: ['data/regions/us.json', 'data/regions/cn.json', 'data/countries-africa.json', 'data/countries-europe.json', 'data/countries-asia.json',
             'data/countries-north-america.json', 'data/countries-south-america.json',
             'data/countries-oceania.json', 'data/entities.json'],
  },

  'mledoze-countries': {
    label: 'mledoze/countries',
    url: 'https://github.com/mledoze/countries',
    endpoint: 'https://raw.githubusercontent.com/mledoze/countries/master/countries.json',
    license: 'ODbL 1.0',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
    // Build-time only: one ISO2 -> ISO3 lookup in build-shapes.mjs. None of their
    // database is redistributed, which is what keeps ODbL's share-alike out of scope.
    provides: 'the ISO2 → ISO3 lookup the shape build joins on (build-time only)',
    writes: ['data/entities.json'],
  },

  'flagcdn': {
    label: 'flagcdn',
    url: 'https://flagcdn.com',
    endpoint: 'https://flagcdn.com/',
    license: 'Public domain',
    licenseUrl: 'https://flagcdn.com/',
    provides: 'every flag image, hotlinked as the page renders',
    runtime: true,
    // Where the host lives in the app, so the generator can prove this entry still
    // matches what the browser actually calls.
    usedBy: 'js/flags.js',
  },

  'wikimedia-commons': {
    label: 'Wikimedia Commons',
    url: 'https://commons.wikimedia.org',
    endpoint: 'https://commons.wikimedia.org/wiki/Special:FilePath/',
    license: 'Per file — Commons hosts no non-free media',
    licenseUrl: 'https://commons.wikimedia.org/wiki/Commons:Licensing',
    provides: 'coat-of-arms and World Heritage photographs, hotlinked as the page renders',
    runtime: true,
    usedBy: 'js/emblems.js',
  },
};

// Throwing here rather than writing a half-built registry: a source with no licence is
// exactly the thing this feature exists to make impossible.
const REQUIRED = ['label', 'url', 'endpoint', 'license', 'provides'];
export function assertComplete() {
  for (const [id, s] of Object.entries(SOURCES)) {
    for (const field of REQUIRED) {
      if (!s[field]) throw new Error(`source "${id}" has no ${field}`);
    }
    if (!s.runtime && !s.writes?.length) throw new Error(`source "${id}" writes nothing and is not runtime`);
    if (s.runtime && !s.usedBy) throw new Error(`runtime source "${id}" does not say which file uses it`);
  }
}
