import { calculateAge, isValidAge } from './age';

describe('calculateAge', () => {
  const today = new Date(2026, 11, 16); // 16 Dec 2026

  it('counts full years when the birthday has passed this year', () => {
    expect(calculateAge('1990-03-14', today)).toBe(36);
  });

  it('does not count the current year before the birthday', () => {
    expect(calculateAge('1990-12-17', today)).toBe(35);
  });

  it('counts the year on the birthday itself', () => {
    expect(calculateAge('1990-12-16', today)).toBe(36);
  });

  it('accepts Date objects', () => {
    expect(calculateAge(new Date(2000, 0, 1), today)).toBe(26);
  });

  it('returns 0 for a baby born this year', () => {
    expect(calculateAge('2026-06-01', today)).toBe(0);
  });
});

describe('isValidAge', () => {
  it.each([0, 1, 42, 150])('accepts %p', (age) => {
    expect(isValidAge(age)).toBe(true);
  });

  it.each([-1, 1.5, 151, NaN])('rejects %p', (age) => {
    expect(isValidAge(age)).toBe(false);
  });
});
