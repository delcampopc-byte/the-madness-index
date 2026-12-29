// Test data only. Borrow stat lines, never publish a mock season or edit a CSV.
import { fieldContext, read } from '../../scripts/official-field.mjs';

export const bracket = {regions: 'WEMS'};

// These keys create the mock CSV. The default bracket has no bid labels.
export const labels = {
  automatic: ['E16','M16','S16','W16','E15','W15'],
  atLarge: ['E11','M11','W11','S11','S10','M10']
};

export function fixture() {
  const app = fieldContext(2027);
  const load = year => app.parseCSV(read('data/csvs/mi_' + year + '_official.csv'));
  const {headers,rows} = load(2026);
  const base = app.validateOfficialField(headers,rows,2026).field;
  const other = load(2025);
  const prior = app.validateOfficialField(other.headers,other.rows,2025).field;
  const keys = [...labels.automatic,...labels.atLarge];
  const extra = prior.filter(([,seed,region])=>keys.includes(region.trim()[0]+seed));
  const teams = [...base,...extra].map((row,i)=>['School '+String(i+1).padStart(2,'0'),...row.slice(1)]);
  const csv = (input=teams)=>[headers,...input].map(row=>row.join(',')).join('\n')+'\n';
  return {headers, teams, csv};
}
