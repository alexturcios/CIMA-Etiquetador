import { BrowserPrintDriver } from './browser';
import { PdfDriver } from './pdf';
import { SimulatorDriver } from './simulator';
import { TsplDriver } from './tspl';
import type { DriverId, PrintDriver } from './types';
import { ZplDriver } from './zpl';

export const DRIVERS: Record<DriverId, PrintDriver> = {
  browser: new BrowserPrintDriver(),
  pdf: new PdfDriver(),
  simulator: new SimulatorDriver(),
  zpl: new ZplDriver(),
  tspl: new TsplDriver(),
};

export const DRIVER_ORDER: DriverId[] = ['browser', 'pdf', 'simulator', 'zpl', 'tspl'];

export type { DriverId, PrintDriver } from './types';
