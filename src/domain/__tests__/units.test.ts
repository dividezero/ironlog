import { fromDisplay, platesPerSide, roundToLoadable, toDisplay } from '../units';

describe('units', () => {
  it('round-trips kg and lb through grams', () => {
    expect(toDisplay(fromDisplay(102.5, 'kg'), 'kg')).toBe(102.5);
    expect(toDisplay(fromDisplay(225, 'lb'), 'lb')).toBe(225);
  });

  it('works out plates per side', () => {
    const plates = [25000, 20000, 15000, 10000, 5000, 2500, 1250];
    expect(platesPerSide(100000, 20000, plates)).toEqual([25000, 15000]);
    expect(platesPerSide(20000, 20000, plates)).toEqual([]);
    expect(platesPerSide(101000, 20000, plates)).toBeNull();
  });

  it('finds a load that a heaviest-first fill would miss', () => {
    // 30 kg a side from 20s and 15s only: greedy takes a 20 and gets stuck.
    expect(platesPerSide(80000, 20000, [20000, 15000])).toEqual([15000, 15000]);
  });

  it('only uses the plates the gym has', () => {
    const gym = [20000, 15000, 10000, 5000, 2500];
    expect(platesPerSide(100000, 20000, gym)).toEqual([20000, 20000]);
    expect(platesPerSide(102500, 20000, gym)).toBeNull();
    expect(platesPerSide(105000, 20000, gym)).toEqual([20000, 20000, 2500]);
  });

  it('rounds to the closest loadable weight', () => {
    const gym = [20000, 15000, 10000, 5000, 2500];
    expect(roundToLoadable(102500, 20000, gym, 'down')).toBe(100000);
    expect(roundToLoadable(102500, 20000, gym, 'up')).toBe(105000);
    expect(roundToLoadable(102500, 20000, gym, 'nearest')).toBe(100000);
    expect(roundToLoadable(104000, 20000, gym, 'nearest')).toBe(105000);
    expect(roundToLoadable(100000, 20000, gym, 'up')).toBe(100000);
    expect(roundToLoadable(15000, 20000, gym, 'up')).toBe(20000);
  });

  it('handles pound plates', () => {
    const lb = [20412, 15876, 11340, 4536, 2268, 1134];
    expect(platesPerSide(fromDisplay(225, 'lb'), 20412, lb)).toEqual([20412, 20412]);
    expect(toDisplay(roundToLoadable(fromDisplay(227, 'lb'), 20412, lb, 'up'), 'lb')).toBe(230);
  });
});
