/**
 * HolidayApp.compare - the team's calendar against the holiday list of one
 * Freshservice business-hours record. Pure. That list has no year: a date
 * typed for last year's Carnival is still there, and still stops the SLA clock.
 */
(function attachCompare(root) {
  /** @returns {string} MM-DD from "--02-09" or "2027-02-09", '' when it is neither */
  function monthDayOf(value) {
    const match = /(\d{2})-(\d{2})$/.exec(String(value ?? ''));
    return match ? `${match[1]}-${match[2]}` : '';
  }

  /**
   * @param {object} raw a business_hours record as the API answers it
   * @returns {object} { id, name, isDefault, workspaceId, holidays: [{ monthDay, name }] }
   */
  function toHours(raw) {
    const list = Array.isArray(raw.list_of_holidays) ? raw.list_of_holidays : [];
    return {
      id: String(raw.id),
      name: String(raw.name || raw.id),
      isDefault: Boolean(raw.is_default),
      workspaceId: String(raw.workspace_id || ''),
      holidays: list.map((entry) => ({ monthDay: monthDayOf(entry.holiday_date), name: String(entry.holiday_name || '') })).filter((entry) => entry.monthDay)
    };
  }

  /** @returns {Date|null} the listed day in that year; null for February 29 in a common year */
  function dateIn(year, monthDay) {
    const { fromIso, iso } = root.HolidayApp.holidays;
    const date = fromIso(`${year}-${monthDay}`);
    return !Number.isNaN(date.getTime()) && iso(date).endsWith(monthDay) ? date : null;
  }

  /**
   * Closed days count too: next year the same date falls on another weekday.
   *
   * @param {object} hours from toHours
   * @param {object[]} days this year's days off, from holidays.daysOff
   * @param {number} year
   * @param {object[]} before last year's days off, to recognise a date left behind
   * @returns {{missing: object[], extra: object[]}} missing: [{ date, label }]; extra: [{ date, label, stale }]
   */
  function compare(hours, days, year, before) {
    const { monthDay } = root.HolidayApp.holidays;
    const listed = new Set(hours.holidays.map((entry) => entry.monthDay));
    const wanted = new Set(days.map((day) => monthDay(day.date)));
    const old = new Set(before.map((day) => monthDay(day.date)));
    const extra = hours.holidays
      .filter((entry) => !wanted.has(entry.monthDay))
      .map((entry) => ({ date: dateIn(year, entry.monthDay), label: entry.name, stale: old.has(entry.monthDay) }))
      .filter((entry) => entry.date)
      .sort((a, b) => a.date - b.date);
    return { missing: days.filter((day) => !listed.has(monthDay(day.date))), extra };
  }

  /** @returns {object[]} each date once, with how many lists it came from */
  function merge(lists) {
    const { monthDay } = root.HolidayApp.holidays;
    const days = new Map();
    lists.flat().forEach((day) => {
      const known = days.get(monthDay(day.date));
      if (known) known.count += 1;
      else days.set(monthDay(day.date), Object.assign({ count: 1 }, day));
    });
    return Array.from(days.values()).sort((a, b) => a.date - b.date);
  }

  /**
   * @param {object[]} results what compare gave for each business hour
   * @returns {{missing: object[], extra: object[]}} the same days, once each, with `count`
   */
  function combine(results) {
    return { missing: merge(results.map((result) => result.missing)), extra: merge(results.map((result) => result.extra)) };
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.compare = { monthDayOf, toHours, dateIn, compare, combine };
})(typeof window === 'undefined' ? globalThis : window);
