/**
 * HolidayApp.i18n - every string an agent or an admin reads, in their language.
 *
 * English is the source of truth: app/locales/en.json is complete, and every
 * other locale is a translation of it. A key missing from a translation falls
 * back to English rather than to a blank label or a raw key, so a half-finished
 * translation degrades into a bilingual app instead of a broken one.
 *
 * The dictionaries are plain JSON fetched at boot from the app's own static
 * assets (they cannot live in config/: that directory is never served to the
 * browser, and `fdk validate` rejects any file there it does not know).
 *
 * The active dictionary is module state rather than an argument threaded
 * through every pure module. That is deliberate: `t` is a lookup and the
 * dictionary is installed once per page load.
 */
(function attachI18n(root) {
  const DEFAULT_LOCALE = 'en';
  const SUPPORTED = ['en', 'pt-BR', 'es'];

  // Where the JSON lives, relative to the page that loads it.
  const BASE = 'locales/';

  const state = {
    locale: DEFAULT_LOCALE,
    dict: {},
    // Always English. `t` reads it whenever the active locale has no entry.
    fallback: {}
  };

  /**
   * Accepts what a Freshservice profile, a browser or an admin actually reports:
   * "pt-BR", "pt_BR", "pt-br", "pt", "en-GB", "en-US".
   *
   * @param {*} value
   * @returns {string} a supported locale tag, or '' when nothing matches
   */
  function normalize(value) {
    const raw = String(value ?? '').trim().replace(/_/g, '-');
    if (!raw) return '';
    const lower = raw.toLowerCase();
    const exact = SUPPORTED.find((tag) => tag.toLowerCase() === lower);
    if (exact) return exact;
    // "pt-PT" and "pt" both get the pt-BR translation: it is the only
    // Portuguese this app has, and Portuguese beats English for that agent.
    const primary = lower.split('-')[0];
    return SUPPORTED.find((tag) => tag.toLowerCase().split('-')[0] === primary) || '';
  }

  /**
   * Freshservice spells the agent's language differently depending on how the
   * account was provisioned, so every place it has been seen is read.
   *
   * @param {object} loggedInUser the client.data.get('loggedInUser') payload
   * @returns {string} the raw language tag, or ''
   */
  function agentLanguage(loggedInUser) {
    const user = loggedInUser || {};
    const agent = user.agent || {};
    const places = [
      (user.user || {}).language,
      (user.contact || {}).language,
      user.language,
      (agent.contact || {}).language,
      agent.language
    ];
    return String(places.find((value) => value) || '').trim();
  }

  /**
   * The language the app speaks on this page load.
   *
   * The admin's install setting wins when it names a language: an account that
   * runs its helpdesk in one language does not want the app switching per
   * agent. Otherwise the agent's own Freshservice profile decides, then the
   * browser, then English.
   *
   * @param {object} params forced, agent, browser
   * @returns {string} a supported locale tag
   */
  function resolve(params) {
    const { forced, agent, browser } = params || {};
    return (
      normalize(forced) || normalize(agent) || normalize(browser) || DEFAULT_LOCALE
    );
  }

  /**
   * @param {string} template e.g. "Looking for order #{numero}..."
   * @param {object} [params]
   * @returns {string} the template with every {name} replaced
   */
  function interpolate(template, params) {
    const values = params || {};
    return String(template ?? '').replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(values, name) ? String(values[name] ?? '') : match
    );
  }

  /**
   * @param {string} key
   * @param {object} [params]
   * @returns {string} the translation, the English text, or the key itself
   */
  function t(key, params) {
    const name = String(key ?? '');
    const found = state.dict[name] ?? state.fallback[name];
    return found === undefined ? name : interpolate(found, params);
  }

  /**
   * @param {string} key
   * @returns {boolean} whether any loaded dictionary carries this key
   */
  function has(key) {
    const name = String(key ?? '');
    return state.dict[name] !== undefined || state.fallback[name] !== undefined;
  }

  /**
   * @returns {string} the active locale tag
   */
  function locale() {
    return state.locale;
  }

  /**
   * @returns {boolean} whether a dictionary has been installed; before that,
   *   t() can only echo keys, whatever the locale tag says
   */
  function loaded() {
    return Object.keys(state.dict).length > 0;
  }

  /**
   * Installs a dictionary. Tests call this directly; the browser reaches it
   * through start().
   *
   * @param {string} tag
   * @param {object} dict the active locale's strings
   * @param {object} [fallback] English, when the active locale is not English
   */
  function use(tag, dict, fallback) {
    state.locale = normalize(tag) || DEFAULT_LOCALE;
    state.dict = dict || {};
    state.fallback = fallback || (state.locale === DEFAULT_LOCALE ? state.dict : {});
  }

  /**
   * @param {object} response whatever fetch answered
   * @returns {Promise<object>} the dictionary it carries, or {}
   */
  async function dictionaryFrom(response) {
    if (response && response.ok === false) return {};
    const body = await response.json();
    return body && typeof body === 'object' ? body : {};
  }

  /**
   * @param {string} tag a supported locale
   * @param {Function} [fetchImpl]
   * @returns {Promise<object>} the dictionary, or {} when it cannot be read
   */
  async function load(tag, fetchImpl) {
    const fetcher = fetchImpl || root.fetch;
    if (typeof fetcher !== 'function') return {};
    try {
      return await dictionaryFrom(
        await fetcher(`${BASE}${tag}.json`, { credentials: 'same-origin' })
      );
    } catch {
      // A dictionary that cannot be read is not a reason to show a blank app:
      // the caller still gets English, and English still falls back to the key.
      return {};
    }
  }

  /**
   * Reads the dictionaries and installs them.
   *
   * English is always loaded, even when it is not the active locale, because it
   * is what an untranslated key falls back to.
   *
   * @param {object} params forced, agent, browser, fetchImpl
   * @returns {Promise<string>} the locale that ended up active
   */
  async function start(params) {
    const options = params || {};
    const wanted = resolve(options);
    const english = await load(DEFAULT_LOCALE, options.fetchImpl);
    const dict = wanted === DEFAULT_LOCALE ? english : await load(wanted, options.fetchImpl);
    // A translation that did not load is not worth switching to.
    const active = Object.keys(dict).length ? wanted : DEFAULT_LOCALE;
    use(active, active === DEFAULT_LOCALE ? english : dict, english);
    return state.locale;
  }

  /**
   * Translates the markup: every element carrying data-i18n gets its text, and
   * data-i18n-<attr> sets that attribute.
   *
   * The English text is written into the HTML as well, so the page reads
   * correctly for the instant before the dictionary lands and stays readable if
   * it never does.
   *
   * @param {Document} doc
   * @returns {number} how many elements were touched
   */
  /**
   * Rewrites an element's label without replacing its children.
   *
   * Crayons' buttons are Stencil components with scoped slots: once they
   * render, the label the HTML declared is a text node that has been moved
   * inside <span class="fw-btn--label">, next to the comment node Stencil uses
   * to remember where it came from. Assigning textContent throws both away, and
   * the button ends up an empty box with a stray line of text beside it - which
   * is exactly what happened to Search, Try again, View order details and
   * Update ticket fields. So the existing text is rewritten where it stands,
   * and textContent is only used when there is nothing to rewrite.
   *
   * @param {Element} element
   * @param {string} value
   */
  function writeText(element, value) {
    const owner = element.ownerDocument || root.document;
    // 4 is NodeFilter.SHOW_TEXT, spelled out so the module needs no globals.
    const walker = owner.createTreeWalker(element, 4);
    let node = walker.nextNode();
    while (node && !String(node.data).trim()) node = walker.nextNode();
    if (node) {
      node.data = value;
      return;
    }
    element.textContent = value;
  }

  /**
   * @param {Document} page
   * @returns {number} how many elements got their text
   */
  function translateText(page) {
    const elements = Array.from(page.querySelectorAll('[data-i18n]'));
    elements.forEach((element) => {
      writeText(element, t(element.getAttribute('data-i18n')));
    });
    return elements.length;
  }

  /**
   * @param {Document} page
   * @param {string} attr the attribute to write, e.g. placeholder
   * @returns {number} how many elements got it
   */
  function translateAttribute(page, attr) {
    const source = `data-i18n-${attr}`;
    const elements = Array.from(page.querySelectorAll(`[${source}]`));
    elements.forEach((element) => {
      element.setAttribute(attr, t(element.getAttribute(source)));
    });
    return elements.length;
  }

  function applyStatic(doc) {
    const page = doc || root.document;
    if (!page || typeof page.querySelectorAll !== 'function') return 0;

    const attributes = ['placeholder', 'title', 'label', 'aria-label'];
    const touched = attributes.reduce(
      (total, attr) => total + translateAttribute(page, attr),
      translateText(page)
    );

    if (page.documentElement) page.documentElement.setAttribute('lang', state.locale);
    return touched;
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.i18n = {
    DEFAULT_LOCALE,
    SUPPORTED,
    BASE,
    normalize,
    agentLanguage,
    dictionaryFrom,
    resolve,
    interpolate,
    t,
    has,
    locale,
    loaded,
    use,
    load,
    start,
    applyStatic
  };
})(typeof window === 'undefined' ? globalThis : window);
