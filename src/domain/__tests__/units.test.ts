import { fromDisplay, platesPerSide, toDisplay } from '../units';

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
});
