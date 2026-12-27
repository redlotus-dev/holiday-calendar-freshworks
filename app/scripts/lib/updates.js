/**
 * HolidayApp.updates - what the Freshdesk and Freshservice updates share:
 * calls that respect the limit per minute, the new list, one save after the other.
 */
(function attachUpdates(root) {
  const MAX_WAITS = 5;
  const WAIT_SECONDS = 30;

  /** @returns {object} the parsed body, {} when unreadable */
  function parse(result) {
    const raw = result && result.response;
    try {
      return (typeof raw === 'string' ? JSON.parse(raw) : raw) || {};
    } catch {
      return {};
    }
  }

  /** @returns {number} the seconds the product asked for, between 1 and 90 */
  function pauseOf(error) {
    const headers = error.headers || {};
    const asked = Number(headers['retry-after'] || headers['Retry-After']) || WAIT_SECONDS;
    return Math.min(Math.max(asked, 1), 90);
  }

  /**
   * Accounts have a limit of calls per minute (50 on a Freshdesk trial), and
   * many teams go past it: wait as asked and go on.
   *
   * @param {object} client
   * @param {string} template named fd… for Freshdesk, fs… for Freshservice
   * @param {object} options what invokeTemplate takes
   * @param {object} pace { wait(ms), onWait(seconds) }
   */
  async function call(client, template, options, pace, waits = 0) {
    const { errors } = root.HolidayApp;
    try {
      return parse(await client.request.invokeTemplate(template, options));
    } catch (error) {
      if (errors.statusOf(error) !== 429 || waits >= MAX_WAITS) throw errors.tag(error, template.startsWith('fd') ? 'freshdesk' : 'freshservice', template);
      const seconds = pauseOf(error);
      pace.onWait(seconds);
      await pace.wait(seconds * 1000);
      return call(client, template, options, pace, waits + 1);
    }
  }

  /**
   * @param {object[]} listed the list as the product keeps it; entries this app cannot read stay
   * @param {object} change { remove: MM-DD[], add: [{ monthDay, name }] }; a day already there keeps its name
   * @param {object} entries { read(entry): { monthDay, name }, write({ monthDay, name }): entry }
   * @returns {object[]} the whole new list, in date order
   */
  function nextList(listed, change, entries) {
    const dayOf = (entry) => entries.read(entry).monthDay;
    const kept = listed.filter((entry) => !change.remove.includes(dayOf(entry)));
    const taken = kept.map(dayOf);
    return kept.concat(change.add.filter((day) => !taken.includes(day.monthDay)).map(entries.write))
      .sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  }

  /** @returns {string} the same text for the same holidays, whatever their order */
  function print(listed, entries) {
    return JSON.stringify(listed.map((entry) => {
      const { monthDay, name } = entries.read(entry);
      return `${monthDay || JSON.stringify(entry)} ${name.trim()}`;
    }).sort());
  }

  /**
   * One that fails does not stop the others, unless the key was refused.
   *
   * @param {function(object): Promise<object>} save takes a job, gives { outcome, listed }
   * @param {object[]} jobs
   * @param {function(number): void} onStep
   * @param {string} source 'freshdesk' | 'freshservice'
   * @returns {Promise<object[]>} one { job, outcome, listed, error } per job; outcome 'failed' with an error
   */
  async function saveAll(save, jobs, onStep, source) {
    const { errors } = root.HolidayApp;
    const results = [];
    let refused = null;
    for (const job of jobs) {
      onStep(results.length);
      try {
        if (refused) throw refused;
        results.push(Object.assign({ job }, await save(job)));
      } catch (error) {
        if ([401, 403].includes(errors.statusOf(error))) refused = error;
        results.push({ job, outcome: 'failed', error: errors.tag(error, source) });
      }
    }
    return results;
  }

  root.HolidayApp = root.HolidayApp || {};
  root.HolidayApp.updates = { parse, call, nextList, print, saveAll };
})(typeof window === 'undefined' ? globalThis : window);
