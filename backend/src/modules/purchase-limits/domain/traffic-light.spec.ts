import { levelFor, percentOf } from './traffic-light';

const thresholds = { warningPct: 60, dangerPct: 85 };

describe('semáforo del límite de compra', () => {
  it.each([
    [0, 'ok'],
    [59.99, 'ok'],
    [60, 'warning'],
    [84.99, 'warning'],
    [85, 'danger'],
    [100, 'danger'],
    [100.01, 'exceeded'],
  ])('%p%% -> %s', (percent, level) => {
    expect(levelFor(percent, thresholds)).toBe(level);
  });

  it('calcula el porcentaje usado', () => {
    expect(percentOf(500, 1000)).toBe(50);
    expect(percentOf(500, 0)).toBe(0);
  });
});
