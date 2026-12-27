/**
 * HolidayApp.product - which product the page is open in. The calendar is the
 * same everywhere; only the section under it depends on the answer.
 */
(function attachProduct(root) {
  const ALIASES = { freshdesk: 'freshdesk', freshservice: 'freshservice' };

  /**
   * @param {*} name as the platform spells it: "freshdesk", "Freshdesk"
   * @returns {string} 'freshdesk' | 'freshservice' | ''
   */
  function normalize(name) {
    return ALIASES[String(name ?? '').trim().toLowerCase()] || '';
  }

  /**
   * An account that bundles products lists several hosts, so the host only
   * decides when it points at a single product.
   *
   * @param {object} payload what client.data.get('currentHost') answered
   * @returns {string}
   */
  function fromHost(payload) {
    const host = (payload || {}).currentHost || payload || {};
    const found = new Set(Object.keys(host.endpoint_urls || {}).filter((name) => host.endpoint_urls[name]).map(normalize).filter(Boolean));
    return found.size === 1 ? Array.from(found)[0] : '';
  }

  /**
   * @param {object} client
   * @returns {string} the product named by the page's own context
   */
  function fromContext(client) {
    const context = client.context || {};
    return normalize((context.productContext || {}).name);
  }

  /**
   * @param {object} client
   * @returns {Promise<string>} '' when the platform does not say: the calendar still works
   */
  async function detect(client) {
    const named = fromContext(client);
    if (named) return named;
    try {
      return fromHost(await client.data.get('currentHost'));
    } catch {
      return '';
    }
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.product = { normalize, fromHost, fromContext, detect };
})(typeof window === 'undefined' ? globalThis : window);
