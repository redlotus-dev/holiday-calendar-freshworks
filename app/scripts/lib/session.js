/**
 * HolidayApp.session - who is using the app and what language they read.
 */
(function attachSession(root) {
  /**
   * @returns {string} the browser's first preferred language tag
   */
  function browserLanguage() {
    const nav = root.navigator || {};
    return String((nav.languages && nav.languages[0]) || nav.language || '');
  }

  /**
   * Freshservice answers client.data.get('loggedInUser') with the agent
   * under `loggedInUser.user`; older payloads put the fields at the top.
   * A failed read answers an empty identity carrying the tagged error: the
   * sidebar only needs the language and falls back to the settings, the
   * full-page app needs the id and shows the error.
   *
   * @param {object} client
   * @returns {Promise<{id: string, email: string, name: string, language: string, error?: Error}>}
   */
  async function readMe(client) {
    try {
      const payload = await client.data.get('loggedInUser');
      const wrapper = (payload || {}).loggedInUser || {};
      const user = [wrapper.user, wrapper.agent, wrapper.contact].find(Boolean) || wrapper;
      return Object.assign(identity(user), { language: root.HolidayApp.i18n.agentLanguage(wrapper) });
    } catch (error) {
      return { id: '', email: '', name: '', language: '', error: root.HolidayApp.errors.tag(error, 'app') };
    }
  }

  /**
   * @param {object} user
   * @returns {{id: string, email: string, name: string}}
   */
  function identity(user) {
    return {
      id: user.id ? String(user.id) : '',
      email: String(user.email || user.primary_email || ''),
      name: nameOf(user)
    };
  }

  /**
   * @param {object} user
   * @returns {string} the display name, or first and last name joined
   */
  function nameOf(user) {
    if (user.name) return String(user.name);
    return [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  }

  /**
   * Loads the dictionary the install setting or the agent profile asks for.
   * Nothing is loaded before this runs (the HTML only carries the static
   * English), so the first call always loads, even when the answer is the
   * default locale; later calls load only to switch language.
   *
   * @param {object} params settings, me, page
   * @returns {Promise<string>} the active locale
   */
  async function applyLocale(params) {
    const i18n = root.HolidayApp.i18n;
    const choice = { forced: params.settings.forcedLanguage, agent: params.me.language, browser: browserLanguage() };
    if (!i18n.loaded() || i18n.resolve(choice) !== i18n.locale()) {
      await i18n.start(choice);
      i18n.applyStatic(params.page);
    }
    return i18n.locale();
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.session = { browserLanguage, readMe, applyLocale };
})(typeof window === 'undefined' ? globalThis : window);
