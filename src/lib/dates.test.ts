import {
  addDays,
  addMonths,
  compareMonths,
  dateFromIso,
  isValidIso,
  isoFromDate,
  monthGrid,
  todayIso,
  weekStartFor,
} from './dates';

describe('dates', () => {
  it('uses the local calendar day, not UTC', () => {
    expect(todayIso(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(isoFromDate(dateFromIso('2024-02-29'))).toBe('2024-02-29');
  });

  it('validates real calendar dates only', () => {
    expect(isValidIso('2026-12-19')).toBe(true);
    expect(isValidIso('2026-02-30')).toBe(false);
    expect(isValidIso('2026-2-3')).toBe(false);
  });

  it('adds days and months across year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addMonths({ year: 2026, month0: 11 }, 1)).toEqual({ year: 2027, month0: 0 });
    expect(addMonths({ year: 2026, month0: 0 }, -1)).toEqual({ year: 2025, month0: 11 });
    expect(compareMonths({ year: 2026, month0: 1 }, { year: 2025, month0: 11 })).toBe(2);
  });

  it('lays out a month in full weeks for either week start', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const sundayFirst = monthGrid({ year: 2026, month0: 11 }, 0);
    expect(sundayFirst[0]).toEqual([
      null,
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
    const mondayFirst = monthGrid({ year: 2026, month0: 11 }, 1);
    expect(mondayFirst[0]?.[1]).toBe('2026-12-01');
    for (const grid of [sundayFirst, mondayFirst]) {
      expect(grid.every((week) => week.length === 7)).toBe(true);
      expect(grid.flat().filter(Boolean)).toHaveLength(31);
    }
  });

  it('picks a week start from the locale', () => {
    expect(weekStartFor('en-US')).toBe(0);
    expect(weekStartFor('en-GB')).toBe(1);
    expect(weekStartFor('fr')).toBe(1);
    expect(weekStartFor('en')).toBe(0);
  });
});
