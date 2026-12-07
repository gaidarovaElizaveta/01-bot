/** Общие помощники presenter'ов: числа в русском формате. */
export const formatNumber = (value, maxFractionDigits = 2) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxFractionDigits }).format(value);

export const signed = (value) => `${value > 0 ? '+' : ''}${formatNumber(value, 1)}`;
