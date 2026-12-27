/**
 * HolidayApp.dom - the handful of DOM operations the controllers need.
 *
 * Everything writes through textContent: names, file contents and field
 * values are user supplied and must never be parsed as HTML.
 */
(function attachDom(root) {
  /**
   * @param {Element|null} element
   * @param {string} value
   */
  function setText(element, value) {
    if (element) element.textContent = String(value ?? '');
  }

  /**
   * @param {Element|null} element
   * @param {boolean} visible
   */
  function setVisible(element, visible) {
    if (!element) return;
    if (visible) element.removeAttribute('hidden');
    else element.setAttribute('hidden', '');
  }

  /**
   * @param {Element|null} element
   * @param {boolean} disabled
   */
  function setDisabled(element, disabled) {
    if (!element) return;
    if (disabled) element.setAttribute('disabled', '');
    else element.removeAttribute('disabled');
  }

  /**
   * @param {Element|null} element
   */
  function clear(element) {
    if (!element) return;
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  /**
   * @param {Document} doc
   * @param {string} tag
   * @param {object} [options] className, text, attrs, children
   * @returns {Element}
   */
  function create(doc, tag, options) {
    const opts = options || {};
    const element = doc.createElement(tag);
    if (opts.className) element.className = opts.className;
    if (opts.text !== undefined) element.textContent = String(opts.text ?? '');
    const attrs = opts.attrs || {};
    Object.keys(attrs).forEach((name) => {
      const value = attrs[name];
      if (value !== null && value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : String(value));
    });
    (opts.children || []).forEach((child) => element.appendChild(child));
    return element;
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.dom = { setText, setVisible, setDisabled, clear, create };
})(typeof window === 'undefined' ? globalThis : window);
