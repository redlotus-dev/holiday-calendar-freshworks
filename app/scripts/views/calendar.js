/**
 * HolidayApp.views.calendar - the twelve months, and the box that opens next
 * to a clicked day.
 */
(function attachCalendar(root) {
  const STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const NAME_MAX = 80;

  /** @returns {string} today in the reader's own time zone, YYYY-MM-DD */
  function today(now) {
    const date = now || new Date();
    return root.HolidayApp.holidays.iso(new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())));
  }

  /**
   * @param {object} ctx the page context (see fullpage.js)
   * @returns {object} { render, open, close, isOpen, focusDay }
   */
  function create(ctx) {
    const { dom, holidays, i18n } = root.HolidayApp;
    const { t } = i18n;
    const make = (tag, options) => dom.create(ctx.doc, tag, options);
    const months = ctx.byId('months');
    const box = ctx.byId('day');
    const state = { focus: '' };

    const buttonOf = (key) => months.querySelector(`[data-day="${key}"]`);
    const longDate = (date) => ctx.format(date, { weekday: 'long', day: 'numeric', month: 'long' });
    const shortDate = (date) => ctx.format(date, { day: 'numeric', month: 'long' });

    /** @returns {string} the class of a day: ticked, holiday not ticked, weekend */
    function look(date, rows) {
      if (rows.some((row) => row.on)) return 'on';
      if (rows.length) return 'off';
      return holidays.isWeekend(ctx.place, date) ? 'weekend' : '';
    }

    function dayButton(date, rows) {
      const key = holidays.iso(date);
      const kind = look(date, rows);
      const names = rows.map((row) => row.label).join(', ');
      const status = rows.length ? t(kind === 'on' ? 'day.on' : 'day.off') : '';
      const button = make('button', {
        className: kind,
        text: date.getUTCDate(),
        attrs: {
          type: 'button',
          'data-day': key,
          tabindex: key === state.focus ? '0' : '-1',      // one tab stop, then the arrow keys
          title: names || null,
          'aria-label': [longDate(date), names, status].filter(Boolean).join(', '),
          disabled: !rows.length && !ctx.canEdit
        }
      });
      if (date.getUTCDate() === 1) button.style.gridColumnStart = String(date.getUTCDay() + 1);
      return button;
    }

    function weekHeads() {
      // 2023-01-01 was a Sunday
      return Array.from({ length: 7 }, (_, index) => make('i', {
        text: ctx.format(new Date(Date.UTC(2023, 0, 1 + index)), { weekday: 'narrow' }), attrs: { 'aria-hidden': 'true' }
      }));
    }

    function monthBox(month, byDay) {
      const first = new Date(Date.UTC(ctx.year, month, 1));
      const length = new Date(Date.UTC(ctx.year, month + 1, 0)).getUTCDate();
      const name = ctx.format(first, { month: 'long' });
      const cells = Array.from({ length }, (_, index) => {
        const date = new Date(Date.UTC(ctx.year, month, index + 1));
        return dayButton(date, byDay.get(holidays.iso(date)) || []);
      });
      return make('div', {
        className: 'hc-month',
        attrs: { role: 'group', 'aria-label': name },
        children: [
          make('div', { className: 'hc-month-name', text: name, attrs: { 'aria-hidden': 'true' } }),
          make('div', { className: 'hc-grid', children: weekHeads().concat(cells) })
        ]
      });
    }

    function render(rows) {
      close(false);
      const now = today();
      if (!state.focus.startsWith(`${ctx.year}-`)) state.focus = now.startsWith(`${ctx.year}-`) ? now : `${ctx.year}-01-01`;
      const byDay = new Map();
      rows.forEach((row) => {
        const key = holidays.iso(row.date);
        byDay.set(key, (byDay.get(key) || []).concat(row));
      });
      const left = months.scrollLeft;
      dom.clear(months);
      for (let month = 0; month < 12; month += 1) months.appendChild(monthBox(month, byDay));
      months.scrollLeft = left;
    }

    /** Phones show one month at a time: start at the month in use. */
    function showFocusMonth() {
      const month = months.children[Number(state.focus.slice(5, 7)) - 1];
      if (month) months.scrollLeft = month.offsetLeft - months.children[0].offsetLeft;
    }

    function focusDay(key) {
      const button = buttonOf(key || state.focus);
      if (button) button.focus({ preventScroll: true });
    }

    function moveTo(key) {
      const next = buttonOf(key);
      const last = buttonOf(state.focus);
      if (!next) return false;
      if (last) last.setAttribute('tabindex', '-1');
      next.setAttribute('tabindex', '0');
      state.focus = key;
      return true;
    }

    const isOpen = () => !box.hasAttribute('hidden');

    function close(refocus) {
      if (!isOpen()) return;
      dom.setVisible(box, false);
      dom.clear(box);
      const button = buttonOf(state.focus);
      if (button) button.classList.remove('picked');
      if (refocus) focusDay();
    }

    /** Runs a change and puts the keyboard back on the day. */
    function commit(op, said, row) {
      const day = state.focus;
      close(false);
      ctx.change(op, t(said, { day: shortDate(row.date), name: row.label }));
      focusDay(day);
    }

    function toggle(row) {
      if (row.own) return commit({ type: 'remove', entry: row.own }, 'said.removed', row);
      return commit({ type: 'tick', id: row.id, on: !row.on }, row.on ? 'said.removed' : 'said.added', row);
    }

    function holidayLine(row) {
      const line = make('div', { className: 'hc-day-line', children: [make('span', { text: row.label })] });
      if (!ctx.canEdit) return line;
      const text = t(row.on ? 'day.take' : 'day.put');
      const button = make('button', { className: row.on ? 'hc-button' : 'hc-button hc-primary', text, attrs: { type: 'button', 'aria-label': `${text}: ${row.label}` } });
      button.addEventListener('click', () => toggle(row));
      line.appendChild(button);
      return line;
    }

    function addForm(key) {
      // Left empty, the placeholder is the name.
      const input = make('input', { attrs: { type: 'text', maxlength: NAME_MAX, placeholder: t('day.default') } });
      const form = make('form', {
        className: 'hc-day-form',
        children: [
          make('label', { children: [make('span', { text: t('day.name') }), input] }),
          make('button', { className: 'hc-button hc-primary', text: t('day.add'), attrs: { type: 'submit' } })
        ]
      });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const entry = { d: key, n: input.value.trim() || t('day.default') };
        commit({ type: 'add', entry }, 'said.added', { date: holidays.fromIso(key), label: entry.n });
      });
      return form;
    }

    function boxHead(title) {
      const button = make('button', { className: 'hc-x', text: '×', attrs: { type: 'button', 'aria-label': t('day.close') } });
      button.addEventListener('click', () => close(true));
      return make('div', { className: 'hc-day-head', children: [make('strong', { text: title }), button] });
    }

    /** Next to the day, inside the calendar's width; above it when there is no room under it. */
    function placeBox(button) {
      const area = ctx.byId('calendar').getBoundingClientRect();
      const at = button.getBoundingClientRect();
      const left = at.left - area.left + at.width / 2 - box.offsetWidth / 2;
      box.style.left = `${Math.max(0, Math.min(left, area.width - box.offsetWidth))}px`;
      const above = at.bottom + box.offsetHeight + 14 > root.innerHeight && at.top > box.offsetHeight + 14;
      box.style.top = `${above ? at.top - area.top - box.offsetHeight - 8 : at.bottom - area.top + 8}px`;
    }

    function open(key) {
      close(false);
      if (!moveTo(key)) return;
      const button = buttonOf(key);
      const rows = ctx.rows(ctx.year).filter((row) => holidays.iso(row.date) === key);
      const title = longDate(holidays.fromIso(key));
      box.setAttribute('aria-label', title);
      box.appendChild(boxHead(title));
      if (rows.length) rows.forEach((row) => box.appendChild(holidayLine(row)));
      else box.appendChild(addForm(key));
      button.classList.add('picked');
      dom.setVisible(box, true);
      placeBox(button);
      (box.querySelector('input, .hc-day-line button') || box.querySelector('button')).focus({ preventScroll: true });
    }

    function onKey(event) {
      const step = STEPS[event.key];
      const key = event.target.getAttribute('data-day');
      if (!step || !key) return;
      event.preventDefault();
      const date = holidays.fromIso(key);
      date.setUTCDate(date.getUTCDate() + step);
      if (moveTo(holidays.iso(date))) buttonOf(state.focus).focus();
    }

    months.addEventListener('click', (event) => {
      const button = event.target.closest('[data-day]');
      if (!button) return;
      if (button.classList.contains('picked')) close(true);
      else open(button.getAttribute('data-day'));
    });
    months.addEventListener('keydown', onKey);
    months.addEventListener('scroll', () => close(false));
    ctx.byId('turn').addEventListener('click', (event) => {     // narrow pages show one month at a time
      const step = Number(event.target.getAttribute('data-step'));
      if (step) months.scrollBy({ left: step * (months.children[1].offsetLeft - months.children[0].offsetLeft), behavior: 'smooth' });
    });
    ctx.doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close(true);
    });
    ctx.doc.addEventListener('pointerdown', (event) => {
      if (!box.contains(event.target) && !months.contains(event.target)) close(false);
    });

    return { render, open, close, isOpen, focusDay, showFocusMonth };
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.views = root.HolidayApp.views || {};
  root.HolidayApp.views.calendar = { create, today };
})(typeof window === 'undefined' ? globalThis : window);
