import { cleanAccessoryName } from '../accessories';

describe('cleanAccessoryName', () => {
  it('tidies typed names', () => {
    expect(cleanAccessoryName('  lat   pulldown ')).toBe('Lat pulldown');
    expect(cleanAccessoryName('DB curl')).toBe('DB curl');
    expect(cleanAccessoryName('   ')).toBe('');
  });
});
