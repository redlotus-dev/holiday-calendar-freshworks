/**
 * HolidayApp.holidays - the holidays of one place in one year, with the team's
 * own changes on top. Pure.
 *
 * Country file (app/holidays/<CC>.json):
 *   { wk: weekend days, 0 = Monday, names: [{ o, en?, pt?, es? }],
 *     y: { year: [[MMDD, kind, name index, flags]] },
 *     sub: { code: { n: name, wk?, year: { add, del } } } }
 * Kinds: P public, O optional, B bank, G public sector, H half day.
 * Flags: e estimated date, o day off moved.
 *
 * Team record: { ticks: { "<name>|<nth>": boolean }, own: [{ d: "2027-01-25", n: "..." }] }
 */
(function attachHolidays(root) {
  const EMPTY_RECORD = Object.freeze({ ticks: Object.freeze({}), own: Object.freeze([]) });

  // Dates are always UTC, so no time zone moves a day.
  /** @returns {string} YYYY-MM-DD */
  function iso(date) {
    return date.toISOString().slice(0, 10);
  }

  /** @returns {Date} */
  function fromIso(text) {
    return new Date(`${text}T00:00:00Z`);
  }

  /** @returns {string} MM-DD, all a help desk calendar keeps */
  function monthDay(date) {
    return iso(date).slice(5);
  }

  /** @returns {object|null} the region's differences from the country */
  function regionOf(place) {
    return (place.region && (place.data.sub || {})[place.region]) || null;
  }

  /**
   * @param {object} place { data, region }
   * @param {Date} date
   * @returns {boolean}
   */
  function isWeekend(place, date) {
    const region = regionOf(place) || {};
    return (region.wk || place.data.wk).includes((date.getUTCDay() + 6) % 7);
  }

  /** @returns {Array[]} the raw rows of the year, the region's differences applied */
  function rawRows(place, year) {
    const rows = place.data.y[year] || [];
    const changes = (regionOf(place) || {})[year];
    if (!changes) return rows;
    const gone = new Set((changes.del || []).map((row) => row.join('|')));
    return rows.filter((row) => !gone.has(row.join('|'))).concat(changes.add || []);
  }

  /** @returns {object} one raw row as the page shows it */
  function toRow(place, year, lang, raw) {
    const [mmdd, kind, index, flags] = raw;
    const name = place.data.names[index];
    return {
      date: fromIso(`${year}-${mmdd.slice(0, 2)}-${mmdd.slice(2)}`),
      kind,
      label: name[lang] || name.en || name.o,
      original: name.o,
      estimated: String(flags || '').includes('e'),
      moved: String(flags || '').includes('o'),
      own: null
    };
  }

  const byDate = (a, b) => a.date - b.date;

  /**
   * The published holidays. The name, not the date, is the tick's key: a tick
   * follows Carnival into the next year.
   */
  function published(place, year, lang, record) {
    const seen = {};
    return rawRows(place, year).map((raw) => toRow(place, year, lang, raw)).sort(byDate).map((row) => {
      seen[row.original] = (seen[row.original] || 0) + 1;
      const id = `${row.original}|${seen[row.original]}`;
      const ticked = id in record.ticks ? Boolean(record.ticks[id]) : row.kind === 'P';
      return Object.assign(row, { id, on: ticked });
    });
  }

  /** The days the team added. */
  function added(year, record) {
    return record.own.filter((entry) => entry.d.startsWith(`${year}-`)).map((entry) => ({
      date: fromIso(entry.d), kind: 'X', label: entry.n, original: entry.n, estimated: false, moved: false, own: entry, id: '', on: true
    }));
  }

  /**
   * @param {object} place { data, region }
   * @param {number} year
   * @param {string} lang 'en' | 'pt' | 'es'
   * @param {object} record the team's changes
   * @returns {object[]} every holiday of the year in date order, ticked or not
   */
  function rowsOf(place, year, lang, record) {
    const changes = record || EMPTY_RECORD;
    return published(place, year, lang, changes).concat(added(year, changes)).sort(byDate);
  }

  /**
   * @param {object[]} rows
   * @returns {object[]} [{ date, label, estimated }], one per calendar day with a ticked holiday, its names joined
   */
  function daysOff(rows) {
    const days = new Map();
    rows.filter((row) => row.on).forEach((row) => {
      const key = iso(row.date);
      const day = days.get(key);
      if (!day) days.set(key, { date: row.date, label: row.label, estimated: row.estimated });
      else if (!day.label.split(' / ').includes(row.label)) day.label += ` / ${row.label}`;
    });
    return Array.from(days.values()).sort(byDate);
  }

  /**
   * What a calendar that keeps only day and month has to change from one year to the next.
   *
   * @returns {{out: object[], in: object[]}} days to take out and to put in
   */
  function swap(before, after) {
    const old = new Set(before.map((day) => monthDay(day.date)));
    const now = new Set(after.map((day) => monthDay(day.date)));
    return {
      out: before.filter((day) => !now.has(monthDay(day.date))),
      in: after.filter((day) => !old.has(monthDay(day.date)))
    };
  }

  /**
   * Applies one change to a record without touching the original.
   *
   * @param {object} record
   * @param {object} op { type: 'tick', id, on } | { type: 'add', entry } | { type: 'remove', entry }
   *   | { type: 'many', ops }, saved and undone as one
   * @returns {object} the new record
   */
  function apply(record, op) {
    if (op.type === 'many') return op.ops.reduce(apply, record);
    const ticks = Object.assign({}, record.ticks);
    if (op.type === 'tick') {
      if (op.on === null) delete ticks[op.id];
      else ticks[op.id] = op.on;
      return { ticks, own: record.own };
    }
    const others = record.own.filter((entry) => entry.d !== op.entry.d || entry.n !== op.entry.n);
    return { ticks, own: op.type === 'add' ? others.concat(op.entry) : others };
  }

  /**
   * @param {object} record as it was before the change
   * @param {object} op the change
   * @returns {object} the change that takes it back
   */
  function inverse(record, op) {
    if (op.type === 'many') return { type: 'many', ops: op.ops.map((one) => inverse(record, one)).reverse() };
    if (op.type === 'tick') return { type: 'tick', id: op.id, on: op.id in record.ticks ? record.ticks[op.id] : null };
    return { type: op.type === 'add' ? 'remove' : 'add', entry: op.entry };
  }

  /**
   * @param {object} data a country file
   * @param {string} locale
   * @returns {object[]} [{ code, name }] in the reader's alphabetical order
   */
  function regionsOf(data, locale) {
    const sub = data.sub || {};
    return Object.keys(sub).map((code) => ({ code, name: sub[code].n })).sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true }));
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.holidays = { EMPTY_RECORD, iso, fromIso, monthDay, isWeekend, rowsOf, daysOff, swap, apply, inverse, regionsOf };
})(typeof window === 'undefined' ? globalThis : window);
