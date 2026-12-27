/**
 * HolidayApp.imports - reads a spreadsheet of holidays saved as CSV and says
 * what it would change. Pure: nothing is saved here.
 *
 * Excel rewrites the template when it saves it: the date in the order of the
 * computer, another separator, and on Windows often another encoding. All of
 * these are read.
 */
(function attachImports(root) {
  const MAX_BYTES = 200000;
  const MAX_RECORD_BYTES = 38000;      // the store keeps 40 KB per place, its name included
  const NAME_MAX = 80;
  const SEPARATORS = [';', ',', '\t'];
  const DATE_HEADS = ['date', 'data', 'fecha'];
  const NAME_HEADS = ['holiday', 'feriado', 'name', 'nome', 'nombre'];
  const EXAMPLE = /^(example|exemplo|ejemplo)\s*:/i;
  const YEAR_FIRST = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/;
  const YEAR_LAST = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/;
  const NAMED_SEPARATOR = /^\ufeff?"?sep=(.)"?[^\r\n]*(?:\r\n|\n|\r|$)/i;      // the first line of the template
  const WORKBOOKS = [[0x50, 0x4b, 0x03, 0x04], [0xd0, 0xcf, 0x11, 0xe0]];      // .xlsx and .xls

  const plain = (text) => String(text).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /** Accented letters are 0xC0 and up in Windows files, 0x80 to 0x9F in old Mac ones. */
  function oldEncoding(bytes) {
    const count = (from, to) => bytes.filter((byte) => byte >= from && byte <= to).length;
    return count(0x80, 0x9f) > count(0xc0, 0xff) ? 'macintosh' : 'windows-1252';
  }

  /**
   * @param {ArrayBuffer} buffer
   * @returns {{text: string, problem: string}} problem: '' | 'excel' | 'tooBig'
   */
  function decode(buffer) {
    const bytes = new Uint8Array(buffer);
    if (WORKBOOKS.some((mark) => mark.every((byte, index) => bytes[index] === byte))) return { text: '', problem: 'excel' };
    if (bytes.length > MAX_BYTES) return { text: '', problem: 'tooBig' };
    try {
      return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), problem: '' };
    } catch {
      return { text: new TextDecoder(oldEncoding(bytes)).decode(bytes), problem: '' };
    }
  }

  /** @returns {string} the separator the first line uses most */
  function separatorOf(text) {
    const first = text.split(/\r\n|\n|\r/).find((line) => line.trim()) || '';
    const counts = SEPARATORS.map((separator) => first.split(separator).length);
    return SEPARATORS[counts.indexOf(Math.max(...counts))];
  }

  function cellOf(raw) {
    const text = /^".*"$/s.test(raw) ? raw.slice(1, -1).replace(/""/g, '"') : raw;
    return text.trim().replace(/^'(?=[=+\-@])/, '');      // the mark files.csvCell puts before a formula
  }

  /**
   * @param {string} text
   * @returns {{line: number, cells: string[]}[]} the rows with something in them, numbered as in the spreadsheet
   */
  function table(text) {
    const named = NAMED_SEPARATOR.exec(text);
    const separator = separatorOf(named ? text.slice(named[0].length) : text);
    const cell = new RegExp(`("(?:[^"]|"")*"|[^${separator}\\r\\n]*)(${separator}|\\r\\n|\\n|\\r|$)`, 'g');
    const rows = [[]];
    for (const [, raw, end] of text.matchAll(cell)) {
      rows[rows.length - 1].push(cellOf(raw));
      if (end !== separator) rows.push([]);
    }
    return rows.map((cells, index) => ({ line: index + 1, cells })).filter((row) => row.cells.some(Boolean) && !(named && row.line === 1));
  }

  /** @returns {{date: number, name: number, body: object[]}} which column holds what, and the rows under the header */
  function columns(rows) {
    const first = rows.length ? rows[0].cells : [];
    if (first.some((text) => YEAR_FIRST.test(text) || YEAR_LAST.test(text))) return { date: 0, name: 1, body: rows };
    const at = (names) => first.findIndex((text) => names.includes(plain(text)));
    const date = Math.max(at(DATE_HEADS), 0);
    const name = at(NAME_HEADS);
    return { date, name: name < 0 ? date + 1 : name, body: rows.slice(1) };
  }

  /**
   * "25/01/2027" proves that the day comes first, "01/25/2027" that the month
   * does, "03/04/2027" proves nothing.
   *
   * @param {string[]} dates as written
   * @returns {{proven: string, open: boolean}} proven: 'day' | 'month' | ''; open: whether somebody has to say
   */
  function orderOf(dates) {
    const pairs = dates.map((text) => YEAR_LAST.exec(text)).filter(Boolean).map((match) => [Number(match[1]), Number(match[2])]);
    const day = pairs.some(([first]) => first > 12);
    const month = pairs.some(([, second]) => second > 12);
    const proven = (day !== month && (day ? 'day' : 'month')) || '';
    return { proven, open: !proven && pairs.some(([first, second]) => first !== second && first <= 12 && second <= 12) };
  }

  /** @returns {string[]} [year, month, day] as written, or [] when the text is not a date */
  function partsOf(text, order) {
    const long = YEAR_FIRST.exec(text);
    if (long) return long.slice(1);
    const short = YEAR_LAST.exec(text);
    if (!short) return [];
    const [, first, second, year] = short;
    return [year.padStart(4, '20')].concat(order === 'day' ? [second, first] : [first, second]);
  }

  /** @returns {string} YYYY-MM-DD, '' when it is not a day of the calendar */
  function isoOf(text, order) {
    const iso = partsOf(text, order).map((part) => part.padStart(2, '0')).join('-');
    const date = new Date(`${iso}T00:00:00Z`);
    return iso && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
  }

  /** @returns {string} why a line cannot be used, '' when it can */
  function reasonOf(entry, years) {
    if (!entry.iso) return 'badDate';
    if (!years.includes(Number(entry.iso.slice(0, 4)))) return 'badYear';
    return entry.name.length > NAME_MAX ? 'longName' : '';
  }

  /**
   * @param {string} text the file
   * @param {object} options order: 'day' | 'month', used when the file proves neither; years: the ones the calendar has
   * @returns {{entries: object[], unread: object[], examples: number, open: boolean, order: string}}
   */
  function read(text, options) {
    const { date, name, body } = columns(table(text));
    const written = body.map(({ line, cells }) => ({ line, text: cells[date] || '', name: cells[name] || '' }));
    const lines = written.filter((entry) => !EXAMPLE.test(entry.name));
    const { proven, open } = orderOf(lines.map((entry) => entry.text));
    const order = proven || options.order;
    const all = lines.map((entry) => Object.assign(entry, { iso: isoOf(entry.text, order) }))
      .map((entry) => Object.assign(entry, { reason: reasonOf(entry, options.years) }));
    return { entries: all.filter((entry) => !entry.reason), unread: all.filter((entry) => entry.reason), examples: written.length - lines.length, open, order };
  }

  /**
   * A day that is already ticked stays as it is, so the same file can be
   * imported twice. A holiday the calendar knows by that name is ticked; any
   * other day is added.
   *
   * @param {object[]} entries what read() found
   * @param {Function} rowsOf year => the calendar's rows of that year
   * @param {string} unnamed the name for a day without one
   * @returns {{op: object, days: object[], known: number}} op: one change for holidays.apply
   */
  function plan(entries, rowsOf, unnamed) {
    const { iso, fromIso } = root.HolidayApp.holidays;
    const years = new Set(entries.map((entry) => Number(entry.iso.slice(0, 4))));
    const rows = Array.from(years).flatMap((year) => rowsOf(year));
    const taken = new Set(rows.filter((row) => row.on).map((row) => iso(row.date)));
    const days = [];
    entries.forEach((entry) => {
      if (taken.has(entry.iso)) return;
      taken.add(entry.iso);
      const label = entry.name || unnamed;
      const row = rows.find((other) => iso(other.date) === entry.iso && [other.label, other.original].map(plain).includes(plain(label)));
      const op = row ? { type: 'tick', id: row.id, on: true } : { type: 'add', entry: { d: entry.iso, n: label } };
      days.push({ date: fromIso(entry.iso), label, op });
    });
    days.sort((a, b) => a.date - b.date);
    return { op: { type: 'many', ops: days.map((day) => day.op) }, days, known: entries.length - days.length };
  }

  /** @returns {boolean} whether the store can keep the record */
  function fits(record) {
    return new TextEncoder().encode(JSON.stringify(record)).length <= MAX_RECORD_BYTES;
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.imports = { NAME_MAX, decode, table, orderOf, isoOf, read, plan, fits };
})(typeof window === 'undefined' ? globalThis : window);
