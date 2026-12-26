// Every surface of the city by name. How each looks is in materials/, one file per part of the city.
import { noise, maker } from './materials/kit.js';
import { buildings } from './materials/buildings.js';
import { ground } from './materials/ground.js';
import { weathered } from './materials/weather.js';
import { onRoad } from './materials/road.js';
import { plants } from './materials/plants.js';
import { gardens } from './materials/gardens.js';
import { DEEP } from './materials/depth.js';
export { DEEP };
import { rail } from './materials/rail.js';
import { station } from './materials/station.js';
import { townhall } from './materials/townhall.js';

export const SURFACES = ['asphalt', 'setts', 'slabs', 'pavers', 'tiles', 'slates', 'plaster', 'brick', 'stone', 'rubble', 'gravel', 'bark', 'trail', 'litter']; // scanned, from Poly Haven (tools/fetch_materials.py)

const WEAR = { plaster: ['oldhome', 'newhome', 'widehome', 'home', 'plain', 'render', 'shop', 'roughcast', 'boards'], wall: ['brickhome', 'brickwall', 'slatehome', 'slatewall', 'hall', 'church', 'stone', 'rubble', 'ashlar', 'band', 'enamel', 'ceramic', 'steelwork', 'cladding'], roof: ['tiles', 'slates', 'gravel'], asphalt: ['parking', 'lane', 'yard'], paving: ['square', 'zone', 'town', 'band_', 'platform', 'platformtop', 'stand', 'darkpaving', 'bedding'] };

const ROAD = { asphalt: ['street', 'mended'], paving: ['walk', 'setts_', 'guide'], gutter: ['gutter'], kerb: ['kerb'], line: ['line'] }; // beside a carriageway and on it

export const paint = (anisotropy, scans) => {
  const all = ({ ...buildings(anisotropy, scans), ...ground(anisotropy, scans), ...plants(anisotropy, scans), ...gardens(anisotropy, scans), ...rail(anisotropy, scans), ...townhall(anisotropy, scans), ...station(anisotropy, scans), noise: maker(anisotropy, scans, 4).make(noise()).map });
  for (const [kind, names] of Object.entries(WEAR)) for (const n of names) weathered(all[n], kind);
  for (const [kind, names] of Object.entries(ROAD)) for (const n of names) onRoad(all[n], kind);
  return all;
};
