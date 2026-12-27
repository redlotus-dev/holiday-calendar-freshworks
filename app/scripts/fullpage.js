/**
 * The page controller: starts the platform client, loads the place the team
 * opens on, and runs every change (shown at once, then saved, taken back when
 * the save fails).
 */
(function attachFullPage(root) {
  const APP_POLL_MS = 50;
  const APP_POLL_LIMIT = 200;
  const DATA = 'holidays/';
  const FALLBACK_COUNTRY = { en: 'US', pt: 'BR', es: 'MX' };
  const PLANNING_MONTH = 9;      // from October on, people plan the next year

  /** The platform's `app` global can land after this script; poll for it. */
  function whenApp() {
    return new Promise((resolve, reject) => {
      const tick = (tries) => {
        if (root.app && typeof root.app.initialized === 'function') return resolve(root.app);
        if (tries >= APP_POLL_LIMIT) return reject(new Error('The Freshworks client did not load'));
        return setTimeout(() => tick(tries + 1), APP_POLL_MS);
      };
      tick(0);
    });
  }

  /** Reads one of the app's own data files. */
  async function readData(name) {
    try {
      const response = await root.fetch(`${DATA}${name}.json`, { credentials: 'same-origin' });
      if (!response.ok) throw Object.assign(new Error(`${name}.json`), { status: response.status });
      return await response.json();
    } catch (error) {
      throw root.HolidayApp.errors.tag(error, 'data');
    }
  }

  /** @returns {number} the year to open on */
  function startYear(years, now) {
    const wanted = now.getFullYear() + (now.getMonth() >= PLANNING_MONTH ? 1 : 0);
    return Math.min(Math.max(wanted, years[0]), years[years.length - 1]);
  }

  /** @returns {string} the country in the browser's language tags, else the usual one for the language */
  function guessCountry(countries, tags, lang) {
    const found = tags.map((tag) => (/[-_]([A-Z]{2})\b/.exec(tag) || [])[1]).find((code) => countries.includes(code));
    return found || FALLBACK_COUNTRY[lang];
  }

  /** @returns {object} what the views share */
  function createContext(doc) {
    const { i18n, dom, errors, holidays } = root.HolidayApp;
    const ctx = {
      doc, client: null, product: '', canEdit: false, store: null, views: {}, index: null, home: null,
      place: null, year: 0, record: holidays.EMPTY_RECORD, pending: 0, turn: 0
    };
    ctx.byId = (id) => doc.getElementById(id);
    ctx.wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
    ctx.lang = () => i18n.locale().split('-')[0];
    ctx.format = (date, options) => new Intl.DateTimeFormat(i18n.locale(), Object.assign({ timeZone: 'UTC' }, options)).format(date);
    ctx.rows = (year) => holidays.rowsOf(ctx.place, year, ctx.lang(), ctx.record);
    ctx.countryName = (code) => {
      try {
        return new Intl.DisplayNames([i18n.locale()], { type: 'region' }).of(code) || code;
      } catch {
        return code;
      }
    };
    ctx.placeName = () => [ctx.countryName(ctx.place.country), ctx.place.region && ctx.place.data.sub[ctx.place.region].n].filter(Boolean).join(', ');
    ctx.explain = (error) => {
      const described = errors.describe(error);
      const textId = i18n.has(described.textId) ? described.textId : `error.${described.source}.generic`;
      return i18n.t(textId, { detail: errors.reasonOf(error) });
    };
    ctx.notify = (text) => {
      dom.setText(ctx.byId('notice'), text);
      dom.setVisible(ctx.byId('notice'), Boolean(text));
    };
    ctx.change = (op, said) => change(ctx, op, said);
    return ctx;
  }

  // ---- drawing

  /** The line under the calendar: what just happened, and the way back. */
  function say(ctx, text, undo) {
    const { dom, i18n } = root.HolidayApp;
    const line = ctx.byId('said');
    dom.setText(line, text);
    if (!undo) return;
    const button = dom.create(ctx.doc, 'button', { className: 'hc-link', text: i18n.t('said.undo'), attrs: { type: 'button' } });
    button.addEventListener('click', undo);
    line.append(' ', button);
  }

  function samePlace(a, b) {
    return Boolean(a && b) && a.country === b.country && a.region === b.region;
  }

  function render(ctx) {
    const { dom, i18n } = root.HolidayApp;
    const rows = ctx.rows(ctx.year);
    ctx.views.calendar.render(rows);
    ctx.views.list.render(rows);
    ctx.views.helpdesk.render();
    ctx.views.importer.render();
    dom.setVisible(ctx.byId('make-home'), ctx.canEdit && !samePlace(ctx.home, ctx.place));
    dom.setText(ctx.byId('hint'), i18n.t(ctx.canEdit ? 'hint.edit' : 'hint.view'));
  }

  // ---- changes

  /** Shows the saved record when nothing newer is on its way and no box is open. */
  function adopt(ctx, record) {
    if (ctx.pending || JSON.stringify(record) === JSON.stringify(ctx.record)) return;
    ctx.record = record;
    if (!ctx.views.calendar.isOpen()) render(ctx);
  }

  async function save(ctx, op, undo) {
    const { holidays } = root.HolidayApp;
    const place = ctx.place;
    ctx.pending += 1;
    try {
      const record = await ctx.store.change(place, op);
      ctx.pending -= 1;
      if (ctx.place === place) adopt(ctx, record);
    } catch (error) {
      ctx.pending -= 1;
      if (ctx.place === place) {
        ctx.record = holidays.apply(ctx.record, undo);
        render(ctx);
        say(ctx, '');
      }
      ctx.notify(ctx.explain(error));
    }
  }

  /**
   * @param {object} ctx
   * @param {object} op see holidays.apply
   * @param {string} said the sentence to show, '' when this is the undo itself
   * @returns {Promise<void>} settles when the change is saved, or taken back
   */
  function change(ctx, op, said) {
    const { holidays } = root.HolidayApp;
    const undo = holidays.inverse(ctx.record, op);
    ctx.record = holidays.apply(ctx.record, op);
    ctx.notify('');
    render(ctx);
    say(ctx, said, said && (() => {
      change(ctx, undo, '');
      ctx.views.calendar.focusDay();
    }));
    return save(ctx, op, undo);
  }

  // ---- place and year

  function fillSelect(ctx, id, options, value) {
    const { dom } = root.HolidayApp;
    const select = ctx.byId(id);
    dom.clear(select);
    options.forEach(([code, text]) => select.appendChild(dom.create(ctx.doc, 'option', { text, attrs: { value: code } })));
    select.value = String(value);
  }

  function fillRegions(ctx) {
    const { dom, holidays, i18n } = root.HolidayApp;
    const regions = holidays.regionsOf(ctx.place.data, i18n.locale());
    fillSelect(ctx, 'region', [['', i18n.t('pick.whole')]].concat(regions.map((region) => [region.code, region.name])), ctx.place.region);
    dom.setVisible(ctx.byId('region-field'), regions.length > 0);
  }

  /**
   * Loads a country or a region with the team's changes. A later choice wins
   * over a slow answer; a failure leaves what was on screen.
   */
  async function openPlace(ctx, wanted) {
    ctx.turn += 1;
    const mine = ctx.turn;
    ctx.byId('shell').setAttribute('aria-busy', 'true');
    try {
      const [data, record] = await Promise.all([readData(wanted.country), ctx.store.loadDays(wanted)]);
      if (mine !== ctx.turn) return;
      const region = (data.sub || {})[wanted.region] ? wanted.region : '';
      ctx.place = { country: wanted.country, region, data };
      ctx.record = record;
      ctx.notify('');
      say(ctx, '');
      fillRegions(ctx);
      render(ctx);
    } catch (error) {
      if (mine !== ctx.turn) return;
      if (!ctx.place) throw error;
      ctx.notify(ctx.explain(error));
      ctx.byId('region').value = ctx.place.region;
    }
    ctx.byId('country').value = ctx.place.country;
    ctx.byId('shell').removeAttribute('aria-busy');
  }

  async function makeHome(ctx) {
    const { country, region } = ctx.place;
    try {
      await ctx.store.saveHome({ country, region });
      ctx.home = { country, region };
      ctx.notify('');
      say(ctx, root.HolidayApp.i18n.t('said.home', { place: ctx.placeName() }));
      root.HolidayApp.dom.setVisible(ctx.byId('make-home'), !samePlace(ctx.home, ctx.place));
    } catch (error) {
      ctx.notify(ctx.explain(error));
    }
  }

  function bind(ctx) {
    ctx.byId('country').addEventListener('change', (event) => openPlace(ctx, { country: event.target.value, region: '' }));
    ctx.byId('region').addEventListener('change', (event) => openPlace(ctx, { country: ctx.place.country, region: event.target.value }));
    ctx.byId('year').addEventListener('change', (event) => {
      ctx.year = Number(event.target.value);
      say(ctx, '');
      render(ctx);
    });
    ctx.byId('make-home').addEventListener('click', () => makeHome(ctx));
  }

  // ---- start

  async function prepare(ctx, opts) {
    const { session, settings, product, storage } = root.HolidayApp;
    ctx.client = opts.client || await (await whenApp()).initialized();
    const [values, me, name] = await Promise.all([settings.load(ctx.client, opts.wait), session.readMe(ctx.client), product.detect(ctx.client)]);
    await session.applyLocale({ settings: values, me, page: ctx.doc });
    ctx.product = name;
    if (opts.wait) ctx.wait = opts.wait;
    ctx.canEdit = settings.canEdit(values, me.email);
    ctx.store = storage.createStore(ctx.client);
    [ctx.index, ctx.home] = await Promise.all([readData('index'), ctx.store.loadHome()]);
  }

  function createViews(ctx) {
    Object.keys(root.HolidayApp.views).forEach((name) => {
      ctx.views[name] = root.HolidayApp.views[name].create(ctx);
    });
  }

  function fillPlaces(ctx, now) {
    const locale = root.HolidayApp.i18n.locale();
    const countries = ctx.index.countries.map((code) => [code, ctx.countryName(code)]).sort((a, b) => a[1].localeCompare(b[1], locale));
    ctx.year = startYear(ctx.index.years, now);
    fillSelect(ctx, 'country', countries, '');
    fillSelect(ctx, 'year', ctx.index.years.map((year) => [year, year]), ctx.year);
  }

  /**
   * @param {Document} doc
   * @param {object} [options] client, wait, now (for tests)
   * @returns {Promise<object>} the context
   */
  async function start(doc, options) {
    const opts = options || {};
    const { dom, errors, i18n, session } = root.HolidayApp;
    const ctx = createContext(doc);
    try {
      await prepare(ctx, opts);
      createViews(ctx);
      fillPlaces(ctx, opts.now || new Date());
      const guess = { country: guessCountry(ctx.index.countries, root.navigator.languages || [], ctx.lang()), region: '' };
      dom.setVisible(ctx.byId('shell'), true);
      await openPlace(ctx, ctx.home || guess);
      bind(ctx);
      dom.setVisible(ctx.byId('boot'), false);
      ctx.views.calendar.showFocusMonth();
      ctx.views.helpdesk.load();
    } catch (error) {
      // A failure before the texts landed would otherwise show a bare key.
      if (!i18n.loaded()) await i18n.start({ browser: session.browserLanguage() });
      dom.setVisible(ctx.byId('boot'), false);
      dom.setVisible(ctx.byId('shell'), false);
      ctx.notify(ctx.explain(errors.tag(error, 'app')));
    }
    return ctx;
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.fullpage = { whenApp, readData, startYear, guessCountry, start };

  // Deferred scripts run after the page is parsed; tests set autoStart false.
  if (root.HolidayApp.autoStart !== false && root.document && root.document.getElementById('shell')) start(root.document);
})(typeof window === 'undefined' ? globalThis : window);
