/**
 * HolidayApp.settings - the installation parameters as one typed object.
 * The Freshservice API key is secure and never appears here.
 */
(function attachSettings(root) {
  const LANGUAGES = { English: 'en', 'Português (Brasil)': 'pt-BR', Español: 'es' };
  const RETRY_DELAYS = [300, 900];

  /**
   * @param {*} value e-mail addresses as the admin typed them, separated by commas, semicolons or spaces
   * @returns {string[]} lower case, without repeats
   */
  function emailsOf(value) {
    const parts = String(value ?? '').toLowerCase().split(/[\s,;]+/).filter((part) => part.includes('@'));
    return Array.from(new Set(parts));
  }

  /**
   * @param {object} iparams what client.iparams.get() answered
   * @returns {{editors: string[], forcedLanguage: string}}
   */
  function fromIparams(iparams) {
    const raw = iparams || {};
    return { editors: emailsOf(raw.editor_emails), forcedLanguage: LANGUAGES[raw.app_language] || '' };
  }

  /**
   * The first read after a page load can time out, so ask up to three times.
   *
   * @param {object} client
   * @param {function} [wait] ms -> Promise, for tests
   * @returns {Promise<object>}
   */
  async function load(client, wait) {
    const sleep = wait || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    for (let attempt = 0; ; attempt += 1) {
      try {
        return fromIparams(await client.iparams.get());
      } catch (error) {
        if (attempt >= RETRY_DELAYS.length) throw root.HolidayApp.errors.tag(error, 'app');
        await sleep(RETRY_DELAYS[attempt]);
      }
    }
  }

  /**
   * @param {object} settings
   * @param {string} email the signed-in person's address, '' when the product did not say
   * @returns {boolean} whether the page offers changes to them (an empty list means everybody)
   */
  function canEdit(settings, email) {
    return !settings.editors.length || settings.editors.includes(String(email || '').toLowerCase());
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.settings = { LANGUAGES, emailsOf, fromIparams, load, canEdit };
})(typeof window === 'undefined' ? globalThis : window);
