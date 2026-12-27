/**
 * HolidayApp.files - the calendar as an .ics file and as a spreadsheet. Pure.
 */
(function attachFiles(root) {
  const LINE_OCTETS = 74;

  /** Escapes a value for an iCalendar text property. */
  function icsText(value) {
    return String(value).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  }

  /** RFC 5545: at most 75 octets a line, never splitting a character. */
  function fold(line) {
    const encoder = new TextEncoder();
    let out = '';
    let size = 0;
    for (const char of line) {
      const octets = encoder.encode(char).length;
      if (size + octets > LINE_OCTETS) {
        out += '\r\n ';
        size = 1;
      }
      out += char;
      size += octets;
    }
    return out;
  }

  /** @returns {string[]} the lines of one all-day event */
  function eventLines(day, index, info) {
    const { iso } = root.HolidayApp.holidays;
    const end = new Date(day.date);
    end.setUTCDate(end.getUTCDate() + 1);
    const start = iso(day.date).replace(/-/g, '');
    return [
      'BEGIN:VEVENT',
      `UID:${info.id}-${start}-${index}@holiday-calendar`,
      `DTSTAMP:${info.stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${iso(end).replace(/-/g, '')}`,
      `SUMMARY:${icsText(day.label)}`,
      `DESCRIPTION:${icsText([info.place, day.note].filter(Boolean).join('. '))}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT'
    ];
  }

  /**
   * @param {object[]} days [{ date, label, note }]
   * @param {object} info { id: 'br-sp', place: 'Brazil, São Paulo', title, stamp: '20270101T000000Z' }
   * @returns {string}
   */
  function ics(days, info) {
    const head = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Red Lotus Tecnologia//Holiday Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(info.title)}`];
    const events = days.flatMap((day, index) => eventLines(day, index, info));
    return `${head.concat(events, 'END:VCALENDAR').map(fold).join('\r\n')}\r\n`;
  }

  /** A typed name must not run as a formula. */
  function csvCell(value) {
    const text = String(value ?? '');
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /["\r\n;,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  }

  /**
   * @param {Array[]} table rows of cells, the header first
   * @param {string} separator what Excel expects in the reader's language
   * @returns {string}
   */
  function csv(table, separator) {
    return `\ufeff${table.map((row) => row.map(csvCell).join(separator)).join('\r\n')}\r\n`;
  }

  /**
   * A CSV for Excel to open and people to fill in. Which separator Excel
   * expects depends on the computer, so the first line names it. Excel on
   * Windows then misreads accents and the UTF-8 mark: use plain letters only.
   *
   * @param {Array[]} table rows of cells, the header first
   * @returns {string}
   */
  function template(table) {
    return `sep=;\r\n${table.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
  }

  /**
   * Hands a file to the browser. Works inside the app frame after a click.
   */
  function download(doc, name, type, text) {
    const link = doc.createElement('a');
    link.href = root.URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    doc.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => root.URL.revokeObjectURL(link.href), 1000);
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.files = { icsText, fold, ics, csvCell, csv, template, download };
})(typeof window === 'undefined' ? globalThis : window);
