// A dataset's figures for the playing pool. Some differ once territories count as places
// of their own: Morocco borders Western Sahara only then.
export const valuesFor = (ds, territories) =>
  (territories && ds.territoryValues ? { ...ds.values, ...ds.territoryValues } : ds.values);
