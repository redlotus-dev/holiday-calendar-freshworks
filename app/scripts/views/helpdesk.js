/**
 * HolidayApp.views.helpdesk - what to change in the product's own holiday
 * lists. Freshdesk's and Freshservice's are updated from here, all the chosen
 * ones with one click. When Freshdesk's cannot be read, the dates that moved
 * since last year stand in.
 */
(function attachHelpdesk(root) {
  const NAMES_SHOWN = 4;
  const OUTCOMES = ['changed', 'different', 'ignored', 'failed'];
  const PRODUCTS = { freshdesk: 'Freshdesk', freshservice: 'Freshservice' };

  /**
   * @param {object} ctx the page context (see fullpage.js)
   * @returns {object} { render, load }
   */
  function create(ctx) {
    const { dom, holidays, i18n, compare, errors } = root.HolidayApp;
    const t = (textId, params) => i18n.t(textId, Object.assign({ product: PRODUCTS[ctx.product] }, params));
    const make = (tag, options) => dom.create(ctx.doc, tag, options);
    const state = { hours: null, unread: [], chosen: new Set(), error: null, busy: '', picks: [] };

    const adapter = () => (['freshservice', 'freshdesk'].includes(ctx.product) ? root.HolidayApp[ctx.product] : null);
    const desk = () => ctx.product === 'freshdesk';
    const updates = () => Boolean(adapter()) && ctx.canEdit;
    const daysOf = (year) => holidays.daysOff(ctx.rows(year));
    const chosen = () => state.hours.filter((hours) => state.chosen.has(hours.id));
    const resultOf = (hours) => compare.compare(hours, daysOf(ctx.year), ctx.year, daysOf(ctx.year - 1));
    const countOf = (result) => result.missing.length + result.extra.length;
    const label = (hours) => (hours.workspace ? `${hours.name} (${hours.workspace})` : hours.name);

    function setBusy(text) {
      state.busy = text;
      renderHours();
    }

    const pace = () => ({ wait: ctx.wait, onWait: (seconds) => setBusy(t('hours.waiting', { seconds })) });

    // ---- the dates

    /** @returns {string} what the reader should know about the date, '' when nothing */
    function noteOf(day) {
      const total = state.chosen.size;
      const notes = [day.stale ? t('hours.stale', { year: ctx.year - 1 }) : '', day.count < total ? t('hours.of', { count: day.count, total }) : ''].filter(Boolean);
      return notes.length ? ` (${notes.join(', ')})` : '';
    }

    function dayLine(day, choice) {
      const parts = [
        make('b', { text: ctx.format(day.date, { day: 'numeric', month: 'long' }) }), make('span', { text: ` ${day.label}` }), make('span', { className: 'hc-muted', text: noteOf(day) })
      ];
      if (!choice) return make('li', { children: parts });
      const box = make('input', { attrs: { type: 'checkbox', checked: choice.ticked } });
      state.picks.push({ box, day, kind: choice.kind });
      return make('li', { children: [make('label', { className: 'hc-choice', children: [box, make('span', { children: parts })] })] });
    }

    function dateList(title, days, choiceOf) {
      return make('div', { children: [make('h3', { text: title }), make('ul', { className: 'hc-dates', children: days.map((day) => dayLine(day, choiceOf(day))) })] });
    }

    /** With boxes, a date the team may have added on purpose starts unticked. */
    function fillLists(element, out, into, boxes) {
      dom.clear(element);
      if (out.length) element.appendChild(dateList(t('dates.out'), out, (day) => boxes && { kind: 'remove', ticked: day.stale }));
      if (into.length) element.appendChild(dateList(t('dates.in'), into, () => boxes && { kind: 'add', ticked: true }));
    }

    function renderSwap() {
      const before = daysOf(ctx.year - 1);
      const after = daysOf(ctx.year);
      const known = before.length > 0 && after.length > 0;
      const swap = known ? holidays.swap(before, after) : { out: [], in: [] };
      dom.setText(ctx.byId('swap-intro'), t(known ? 'swap.intro' : 'swap.unknown', { before: ctx.year - 1, year: ctx.year }));
      dom.setText(ctx.byId('swap-where'), t('swap.whereFreshdesk'));
      fillLists(ctx.byId('swap-lists'), swap.out, swap.in, false);
    }

    // ---- which business hours

    function teamLine(hours, zone) {
      const box = make('input', { attrs: { type: 'checkbox', value: hours.id, checked: state.chosen.has(hours.id), disabled: Boolean(state.busy) } });
      const count = countOf(resultOf(hours));
      const notes = [hours.timeZone === zone ? '' : hours.timeZone, count ? t('teams.fix', { count }) : t('teams.ok')].filter(Boolean);
      return make('li', {
        children: [make('label', { className: 'hc-choice', children: [box, make('span', { children: [make('span', { text: label(hours) }), make('span', { className: 'hc-muted', text: ` (${notes.join(', ')})` })] })] })]
      });
    }

    function markAll() {
      const all = ctx.byId('teams-all');
      all.checked = state.chosen.size === state.hours.length;
      all.indeterminate = state.chosen.size > 0 && !all.checked;
      all.disabled = Boolean(state.busy);
    }

    function renderTeams() {
      const list = ctx.byId('teams-list');
      const show = Boolean(state.hours) && state.hours.length > 1;
      dom.setVisible(ctx.byId('teams'), show);
      if (!show) return;
      const top = list.scrollTop;
      const zone = (state.hours.find((hours) => hours.isDefault) || state.hours[0]).timeZone;
      dom.clear(list);
      state.hours.forEach((hours) => list.appendChild(teamLine(hours, zone)));
      list.scrollTop = top;
      markAll();
    }

    /** Starts on every one in the time zone of the default. */
    function choose() {
      const known = state.hours.filter((hours) => state.chosen.has(hours.id));
      const main = state.hours.find((hours) => hours.isDefault) || state.hours[0];
      const first = state.hours.filter((hours) => hours.timeZone === main.timeZone);
      state.chosen = new Set((known.length ? known : first).map((hours) => hours.id));
    }

    // ---- the result

    /** @returns {string} the sentence that stands in for a result, '' when there is one */
    function pending() {
      if (state.busy) return state.busy;
      if (state.error) return ctx.explain(state.error);
      if (!state.hours.length) return t('hours.none');
      return state.chosen.size ? '' : t('hours.nobody');
    }

    /** @returns {string} the names, or how many when they are too many to read */
    function namesOf(list) {
      return list.length > NAMES_SHOWN ? t('teams.many', { count: list.length }) : list.map(label).join(', ');
    }

    function verdict(result) {
      const count = countOf(result);
      const text = t(count ? 'hours.differs' : 'hours.same', { hours: namesOf(chosen()), place: ctx.placeName(), year: ctx.year, count });
      return state.unread.length ? `${text} ${t('hours.unread', { names: state.unread.join(', ') })}` : text;
    }

    function renderSave(count) {
      const show = updates() && count > 0;
      const early = ctx.year > new Date().getFullYear();
      dom.setVisible(ctx.byId('hours-save'), show);
      dom.setVisible(ctx.byId('hours-early'), show && early);
      dom.setText(ctx.byId('hours-early'), t('hours.early', { year: ctx.year }));
    }

    function renderResult() {
      const waiting = pending();
      state.picks = [];
      if (waiting) {
        dom.setText(ctx.byId('hours-result'), waiting);
        dom.clear(ctx.byId('hours-lists'));
        renderSave(0);
        return;
      }
      const result = compare.combine(chosen().map(resultOf));
      dom.setText(ctx.byId('hours-result'), verdict(result));
      fillLists(ctx.byId('hours-lists'), result.extra, result.missing, updates());
      renderSave(countOf(result));
    }

    function renderHours() {
      dom.setDisabled(ctx.byId('hours-again'), Boolean(state.busy));
      dom.setVisible(ctx.byId('swap'), desk() && Boolean(state.error));
      renderTeams();
      renderResult();
    }

    // ---- reading and updating

    /** What the last update did, and the way back. */
    function say(text, undo) {
      const line = ctx.byId('hours-said');
      dom.setText(line, text);
      if (!undo) return;
      const button = make('button', { className: 'hc-link', text: t('said.undo'), attrs: { type: 'button' } });
      button.addEventListener('click', undo);
      line.append(' ', button);
    }

    async function load() {
      if (!adapter() || state.busy) return;
      state.error = null;
      say('');
      setBusy(t('hours.loading'));
      try {
        const answer = await adapter().readHours(ctx.client, pace());
        state.hours = answer.hours;
        state.unread = answer.unread;
        choose();
      } catch (error) {
        state.error = errors.tag(error, ctx.product);
      }
      setBusy('');
    }

    function adopt(id, listed) {
      const hours = state.hours.find((entry) => entry.id === id);
      hours.listed = listed;
      hours.holidays = listed.map(adapter().entries.read).filter((entry) => entry.monthDay);
    }

    /** @returns {string} one sentence per outcome, the good one first */
    function summary(results, done) {
      const names = (outcome) => namesOf(results.filter((result) => result.outcome === outcome).map((result) => ({ name: result.job.name })));
      const parts = [names('saved') && t(done, { names: names('saved') })];
      OUTCOMES.forEach((outcome) => parts.push(names(outcome) && t(`hours.${outcome}`, { names: names(outcome) })));
      const failed = results.find((result) => result.error);
      if (failed) parts.push(ctx.explain(failed.error));
      return parts.filter(Boolean).join(' ');
    }

    /** Runs the jobs; what an update saved can be undone, an undo cannot. */
    async function write(jobs, done) {
      say('');
      const onStep = (index) => setBusy(t('hours.saving', { step: index + 1, total: jobs.length }));
      const results = await adapter().saveAll(ctx.client, jobs, Object.assign(pace(), { onStep }));
      results.filter((result) => result.listed).forEach((result) => adopt(result.job.id, result.listed));
      const back = results.filter((result) => result.outcome === 'saved').map(({ job, listed }) => ({ id: job.id, name: job.name, seen: listed, next: job.seen }));
      say(summary(results, done), done === 'hours.saved' && back.length ? () => write(back, 'hours.undone') : null);
      setBusy('');
    }

    /** @returns {object[]} one job per chosen business hour that changes */
    function jobsOf(remove, add) {
      return chosen().map((hours) => ({ id: hours.id, name: label(hours), seen: hours.listed, next: adapter().nextList(hours.listed, remove, add) }))
        .filter((job) => job.next.length !== job.seen.length || job.next.some((entry) => !job.seen.includes(entry)));
    }

    function update() {
      const ticked = (kind) => state.picks.filter((pick) => pick.kind === kind && pick.box.checked).map((pick) => ({ monthDay: holidays.monthDay(pick.day.date), name: pick.day.label }));
      const jobs = jobsOf(ticked('remove').map((entry) => entry.monthDay), ticked('add'));
      if (!jobs.length) {
        say(t('hours.nothing'));
        return undefined;
      }
      return write(jobs, 'hours.saved');
    }

    function render() {
      dom.setVisible(ctx.byId('hours'), Boolean(adapter()));
      if (desk()) renderSwap();
      if (!adapter()) return;
      if (state.hours || state.error) renderHours();
    }

    function wordCard() {
      dom.setText(ctx.byId('hours-title'), t('hours.title'));
      dom.setText(ctx.byId('hours-where'), t(desk() ? 'hours.whereFreshdesk' : 'hours.whereFreshservice'));
      dom.setText(ctx.byId('hours-save'), t('hours.save'));
    }

    function choiceChanged(ids) {
      state.chosen = new Set(ids);
      say('');
      markAll();
      renderResult();
    }

    wordCard();
    ctx.byId('teams-list').addEventListener('change', () => {
      choiceChanged(Array.from(ctx.byId('teams-list').querySelectorAll('input')).filter((box) => box.checked).map((box) => box.value));
    });
    ctx.byId('teams-all').addEventListener('change', (event) => {
      ctx.byId('teams-list').querySelectorAll('input').forEach((box) => { box.checked = event.target.checked; });
      choiceChanged(event.target.checked ? state.hours.map((hours) => hours.id) : []);
    });
    ctx.byId('hours-again').addEventListener('click', load);
    ctx.byId('hours-save').addEventListener('click', update);
    return { render, load };
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.views = root.HolidayApp.views || {};
  root.HolidayApp.views.helpdesk = { create };
})(typeof window === 'undefined' ? globalThis : window);
