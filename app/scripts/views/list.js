/**
 * HolidayApp.views.list - the year as a list with a tick on each holiday, the
 * numbers above the calendar, and the two downloads.
 */
(function attachList(root) {
  const KINDS = ['O', 'B', 'G', 'H'];

  /**
   * @param {object} ctx the page context (see fullpage.js)
   * @returns {object} { render }
   */
  function create(ctx) {
    const { dom, holidays, i18n, files } = root.HolidayApp;
    const { t } = i18n;
    const make = (tag, options) => dom.create(ctx.doc, tag, options);
    const shortDay = (date) => ctx.format(date, { day: 'numeric', month: 'short' });

    /** @returns {string[]} what the reader should know before trusting the date */
    function notes(row) {
      return [row.estimated ? t('note.estimated') : '', row.moved ? t('note.moved') : ''].filter(Boolean);
    }

    const kindOf = (row) => (KINDS.includes(row.kind) ? t(`kind.${row.kind}`) : '');

    function tags(row) {
      const all = [kindOf(row), row.own ? t('kind.own') : ''].concat(notes(row), holidays.isWeekend(ctx.place, row.date) ? t('note.weekend') : '');
      return make('span', { className: 'hc-tags', text: all.filter(Boolean).join(' · ') });
    }

    function flip(row) {
      const op = row.own ? { type: 'remove', entry: row.own } : { type: 'tick', id: row.id, on: !row.on };
      ctx.change(op, t(row.on ? 'said.removed' : 'said.added', { day: ctx.format(row.date, { day: 'numeric', month: 'long' }), name: row.label }));
    }

    function line(row, index) {
      const box = make('input', { attrs: { type: 'checkbox', 'data-row': index, checked: row.on, disabled: !ctx.canEdit } });
      box.addEventListener('change', () => {
        flip(row);
        const again = ctx.byId('list').querySelector(`[data-row="${index}"]`);
        if (again) again.focus({ preventScroll: true });
      });
      const name = [make('span', { text: row.label })];
      if (row.original !== row.label) name.push(make('bdi', { className: 'hc-muted', text: row.original }));
      return make('li', {
        className: row.on ? '' : 'off',
        children: [
          make('label', {
            children: [
              box,
              make('span', { className: 'hc-when', children: [make('b', { text: shortDay(row.date) }), make('span', { text: ctx.format(row.date, { weekday: 'short' }) })] }),
              make('span', { className: 'hc-name', children: name })
            ]
          }),
          tags(row)
        ]
      });
    }

    function renderStats(rows) {
      const days = holidays.daysOff(rows);
      const working = days.filter((day) => !holidays.isWeekend(ctx.place, day.date)).length;
      const today = root.HolidayApp.views.calendar.today();
      const next = days.find((day) => holidays.iso(day.date) >= today);
      const parts = [t('stats.days', { days: days.length, working })];
      if (next) parts.push(t('stats.next', { day: shortDay(next.date), name: next.label }));
      dom.setText(ctx.byId('stats'), parts.join(' '));
      ['ics', 'csv'].forEach((id) => dom.setDisabled(ctx.byId(id), !days.length));
    }

    function render(rows) {
      const list = ctx.byId('list');
      dom.clear(list);
      if (!rows.length) list.appendChild(make('li', { className: 'hc-muted', text: t('list.empty') }));
      rows.forEach((row, index) => list.appendChild(line(row, index)));
      renderStats(rows);
    }

    const ticked = () => ctx.rows(ctx.year).filter((row) => row.on);
    const slug = () => [ctx.place.country, ctx.place.region].filter(Boolean).join('-').toLowerCase();
    const fileName = (extension) => `${[t('files.name'), slug(), ctx.year].join('-')}.${extension}`;

    function saveIcs() {
      const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
      const days = ticked().map((row) => ({ date: row.date, label: row.label, note: notes(row).join(', ') }));
      const place = ctx.placeName();
      files.download(ctx.doc, fileName('ics'), 'text/calendar;charset=utf-8', files.ics(days, { id: slug(), place, title: `${place} ${ctx.year}`, stamp }));
    }

    function saveCsv() {
      const head = ['date', 'weekday', 'holiday', 'type', 'note'].map((name) => t(`csv.${name}`));
      const table = ticked().map((row) => [holidays.iso(row.date), ctx.format(row.date, { weekday: 'long' }), row.label, row.own ? t('kind.own') : kindOf(row) || t('kind.P'), notes(row).join(', ')]);
      files.download(ctx.doc, fileName('csv'), 'text/csv;charset=utf-8', files.csv([head].concat(table), i18n.locale() === 'en' ? ',' : ';'));
    }

    ctx.byId('ics').addEventListener('click', saveIcs);
    ctx.byId('csv').addEventListener('click', saveCsv);
    return { render };
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.views = root.HolidayApp.views || {};
  root.HolidayApp.views.list = { create };
})(typeof window === 'undefined' ? globalThis : window);
