// Every surface of the city by name. How each looks is in materials/, one file per part of the city.
import { noise, maker } from './materials/kit.js';
import { buildings } from './materials/buildings.js';
import { ground } from './materials/ground.js';
import { plants } from './materials/plants.js';

export const SURFACES = ['asphalt', 'setts', 'slabs', 'pavers', 'tiles', 'slates', 'plaster', 'brick', 'stone', 'gravel', 'bark', 'grass']; // scanned, from Poly Haven (tools/fetch_materials.py)

export const paint = (anisotropy, scans) => ({ ...buildings(anisotropy, scans), ...ground(anisotropy, scans), ...plants(anisotropy, scans), noise: maker(anisotropy, scans, 4).make(noise()).map });
