/**
 * HolidayApp.views.importer - the template to fill in, and the file that comes
 * back: first what it would change, then one click to add it all.
 */
(function attachImporter(root) {
  /**
   * @param {object} ctx the page context (see fullpage.js)
   * @returns {object} { render }
   */
  function create(ctx) {
    const { dom, errors, files, holidays, i18n, imports } = root.HolidayApp;
    const { t } = i18n;
    const make = (tag, options) => dom.create(ctx.doc, tag, options);
    const state = { file: '', text: null, order: '', plan: null };

    const longDay = (date) => ctx.format(date, { day: 'numeric', month: 'long', year: 'numeric' });

    /** @returns {string} which number comes first in a date where the reader lives */
    function usualOrder() {
      const locale = i18n.locale() === 'en' ? root.navigator.language : i18n.locale();
      const first = new Intl.DateTimeFormat(locale || 'en').formatToParts(new Date(0)).find((part) => ['day', 'month'].includes(part.type));
      return first.type;
    }

    function saveTemplate() {
      const rows = [
        [t('csv.date'), t('csv.holiday')],
        [`${ctx.year}-01-25`, t('import.exampleCity')],
        [`${ctx.year}-12-24`, t('import.exampleCompany')]
      ];
      files.download(ctx.doc, `${t('import.templateName')}.csv`, 'text/csv', files.template(rows));
    }

    // ---- what the file would change

    function say(text) {
      dom.setText(ctx.byId('import-result'), text);
    }

    function dayLine(day) {
      return make('li', { children: [make('b', { text: longDay(day.date) }), make('span', { text: ` ${day.label}` })] });
    }

    function unreadLine({ line, reason, text, iso }) {
      const { years } = ctx.index;
      const why = t(`import.${reason}`, { text: iso ? longDay(holidays.fromIso(iso)) : text, first: years[0], last: years[years.length - 1], max: imports.NAME_MAX });
      return make('li', { text: t('import.line', { line, why }) });
    }

    function lists(found, plan) {
      const parts = [];
      if (plan.days.length) parts.push(make('ul', { className: 'hc-dates hc-scroll', attrs: { tabindex: '0', 'aria-label': t('import.title') }, children: plan.days.map(dayLine) }));
      if (plan.known) parts.push(make('p', { className: 'hc-muted', text: t('import.known', { count: plan.known }) }));
      if (found.examples) parts.push(make('p', { className: 'hc-muted', text: t('import.examples', { count: found.examples }) }));
      if (found.unread.length) parts.push(make('h3', { text: t('import.unread') }), make('ul', { className: 'hc-scroll', attrs: { tabindex: '0', 'aria-label': t('import.unread') }, children: found.unread.map(unreadLine) }));
      return parts;
    }

    function clearPreview() {
      dom.clear(ctx.byId('import-lists'));
      ['import-order', 'import-add', 'import-cancel'].forEach((id) => dom.setVisible(ctx.byId(id), false));
    }

    function summary(found, plan, room) {
      if (!room) return t('import.full', { file: state.file, place: ctx.placeName() });
      if (plan.days.length) return t('import.found', { file: state.file, place: ctx.placeName(), count: plan.days.length });
      const lines = found.entries.length + found.unread.length + found.examples;
      return t(lines ? 'import.nothing' : 'import.empty', { file: state.file, place: ctx.placeName() });
    }

    /** Runs again on every change of place, year or calendar, so the list is never out of date. */
    function render() {
      dom.setVisible(ctx.byId('import'), ctx.canEdit);
      if (state.text === null) return;
      const found = imports.read(state.text, { order: state.order, years: ctx.index.years });
      const plan = imports.plan(found.entries, ctx.rows, t('day.default'));
      const room = imports.fits(holidays.apply(ctx.record, plan.op));
      state.plan = plan;
      clearPreview();
      say(summary(found, plan, room));
      ctx.byId('import-lists').append(...lists(found, plan));
      ctx.byId('import-first').value = found.order;
      dom.setVisible(ctx.byId('import-order'), found.open);
      dom.setVisible(ctx.byId('import-add'), room && plan.days.length > 0);
      dom.setVisible(ctx.byId('import-cancel'), true);
    }

    // ---- choosing, adding, giving up

    function close(text) {
      state.text = null;
      state.plan = null;
      clearPreview();
      say(text);
    }

    async function choose(event) {
      const [file] = event.target.files;
      if (!file) return;
      state.file = file.name;
      state.order = usualOrder();
      try {
        const { text, problem } = imports.decode(await file.arrayBuffer());
        if (problem) {
          close(t(`import.${problem}`, { file: file.name }));
        } else {
          state.text = text;
          render();
        }
      } catch (error) {
        close(t('import.failed', { file: file.name, detail: errors.reasonOf(error) }));
      }
      event.target.value = '';      // the same file, corrected, can be chosen again
    }

    /** The result has to be on screen: a file of another year opens that year. */
    function showYearOf(days) {
      const years = days.map((day) => day.date.getUTCFullYear());
      if (years.includes(ctx.year)) return;
      [ctx.year] = years;
      ctx.byId('year').value = String(ctx.year);
    }

    function add() {
      const { op, days } = state.plan;
      const said = t('said.imported', { file: state.file, count: days.length });
      close('');
      showYearOf(days);
      ctx.byId('import-choose').focus({ preventScroll: true });
      return ctx.change(op, said);
    }

    ctx.byId('import-template').addEventListener('click', saveTemplate);
    ctx.byId('import-choose').addEventListener('click', () => ctx.byId('import-file').click());
    ctx.byId('import-file').addEventListener('change', choose);
    ctx.byId('import-first').addEventListener('change', (event) => {
      state.order = event.target.value;
      render();
    });
    ctx.byId('import-add').addEventListener('click', add);
    ctx.byId('import-cancel').addEventListener('click', () => {
      close('');
      ctx.byId('import-choose').focus({ preventScroll: true });
    });
    return { render };
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.views = root.HolidayApp.views || {};
  root.HolidayApp.views.importer = { create };
})(typeof window === 'undefined' ? globalThis : window);
