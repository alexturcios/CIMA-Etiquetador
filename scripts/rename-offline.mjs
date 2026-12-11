// Renombra dist-offline/index.html → dist-offline/etiquetas-offline.html (un solo archivo, sin CDN)
import { renameSync, existsSync } from 'node:fs';
const src = new URL('../dist-offline/index.html', import.meta.url);
const dst = new URL('../dist-offline/etiquetas-offline.html', import.meta.url);
if (existsSync(src)) renameSync(src, dst);
console.log('Offline:', decodeURIComponent(dst.pathname));
