// data/borders.json as a ranked dataset. Shared, because build-datasets.mjs rebuilds
// every dataset and build-borders.mjs refreshes just this one without refetching the rest.
export function bordersDataset(borders, entities) {
  const values = {}, territoryValues = {};
  for (const [c, { neighbours }] of Object.entries(borders)) {
    const counted = neighbours.filter((n) => !entities[n].optional).length;
    if (!entities[c].optional) values[c] = counted;
    if (entities[c].optional || counted !== neighbours.length) territoryValues[c] = neighbours.length;
  }
  return {
    id: 'borders',
    name: 'Bordering countries',
    blurb: 'How many countries it shares a land border with, overseas parts included (CIA World Factbook)',
    format: 'count',
    higherFirst: true,
    source: 'factbook',
    values,
    territoryValues,
  };
}

// Why an entity has no count.
export const bordersGap = (code, entity) => (code === 'xs' || entity?.type === 'de-facto'
  ? 'The World Factbook does not draw its borders as a country\'s'
  : 'A territory\'s borders count towards the country it belongs to');
