/**
 * HolidayApp.errors - turns a failed call into a message key the agent can act
 * on, tagged by source so a Freshservice 403 is never blamed on storage.
 */
(function attachErrors(root) {
  /**
   * @param {*} error whatever the platform rejected with
   * @returns {number} the HTTP status, or 0 when there is none
   */
  function statusOf(error) {
    const value = error && (error.status ?? error.statusCode);
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  /**
   * @param {*} value
   * @returns {string} the value when it is text, '' otherwise
   */
  function textOf(value) {
    return typeof value === 'string' ? value : '';
  }

  /**
   * @param {*} raw the response body or message, as text or already parsed
   * @returns {object|null} the body as an object, null when it is not one
   */
  function bodyOf(raw) {
    if (raw && typeof raw === 'object') return raw;
    try {
      const body = JSON.parse(raw);
      return body && typeof body === 'object' ? body : null;
    } catch {
      return null;
    }
  }

  /**
   * Freshservice answers a 400 with { description, errors: [{ field, message, code }] }.
   *
   * @param {object} body
   * @returns {string} the head of the body with the fields it named
   */
  function summaryOf(body) {
    const fields = Array.isArray(body.errors) ? body.errors.map((e) => [textOf(e.field), textOf(e.message)].filter(Boolean).join(': ')).filter(Boolean) : [];
    const head = [body.description, body.message, body.error, body.code].map(textOf).find(Boolean) || '';
    return [head.trim()].concat(fields).filter(Boolean).join('; ');
  }

  /**
   * The platform rejects with a plain object whose response may be text,
   * already parsed, or empty.
   *
   * @param {*} error
   * @returns {string} what the server said, trimmed, '' when it said nothing readable
   */
  function detailOf(error) {
    const raw = error ? [error.response, error.message].find(Boolean) : '';
    const body = bodyOf(raw);
    if (body) return summaryOf(body);
    return textOf(raw).trim().slice(0, 200);
  }

  /**
   * @param {*} error
   * @returns {string} the status and the call that failed, for an error that said nothing
   */
  function fallbackOf(error) {
    const status = statusOf(error);
    if (!status) return textOf(error) || 'no detail';
    const where = error.template ? ` (${error.template})` : '';
    return `HTTP ${status} from ${error.source || 'the server'}${where}`;
  }

  /**
   * @param {*} error
   * @returns {string} always text: the message, what the server said, or the status
   */
  function reasonOf(error) {
    return textOf(error && error.message) || detailOf(error) || fallbackOf(error);
  }

  const STATUS_KEYS = [
    [(status) => status === 401 || status === 403, 'auth'],
    [(status) => status === 404, 'notFound'],
    [(status) => status === 429, 'rateLimit'],
    [(status) => status >= 500, 'down'],
    [(status) => status >= 400, 'rejected']
  ];

  /**
   * @param {*} error
   * @param {string} [source] 'freshservice' | 'storage' | 'app'; read from error.source when omitted
   * @returns {{textId: string, params: object, status: number, source: string}}
   */
  function describe(error, source) {
    const status = statusOf(error);
    const origin = source || (error && error.source) || 'app';
    const params = { source: origin, status, detail: detailOf(error) };
    const match = STATUS_KEYS.find(([test]) => test(status));
    const kind = match ? match[1] : 'generic';
    return { textId: `error.${origin}.${kind}`, params, status, source: origin };
  }

  /**
   * @param {*} error
   * @param {string} source
   * @param {string} [template] the request template that failed
   * @returns {*} the same error, marked with where it came from
   */
  function tag(error, source, template) {
    if (!error || typeof error !== 'object') return error;
    if (!error.source) error.source = source;
    if (template && !error.template) error.template = template;
    return error;
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.errors = { statusOf, detailOf, reasonOf, describe, tag };
})(typeof window === 'undefined' ? globalThis : window);
