import { createConfig, DEFAULT_PRICES, type WindowConfig, type WindowTypeId } from '../src';

export const prices = DEFAULT_PRICES;

export const NO_EXTRAS: WindowConfig['extras'] = {
  mount: false,
  demount: false,
  sill: false,
  drain: false,
  slopes: false,
  net: false,
};

export const config = (
  type: WindowTypeId = 'double',
  patch: Partial<WindowConfig> = {},
): WindowConfig => ({ ...createConfig(type, prices), ...patch });

/** A deep copy whose prices can be changed freely. */
export const copyPrices = () => structuredClone(prices);
