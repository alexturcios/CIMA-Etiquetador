// Genera fixtures/productos_prueba.xlsx — ejecutar con: npm run fixtures  (Node ≥ 23.6)
import { writeFileSync, mkdirSync } from 'node:fs';
import { buildFixtureXlsx } from '../src/lib/fixtureBook.ts';

mkdirSync(new URL('../fixtures/', import.meta.url), { recursive: true });
const out = new URL('../fixtures/productos_prueba.xlsx', import.meta.url);
writeFileSync(out, new Uint8Array(buildFixtureXlsx()));
console.log('Creado', out.pathname);
