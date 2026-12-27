/**
 * HolidayApp.freshservice - reads and updates the holidays of Freshservice's
 * business hours.
 *
 * The documented API only reads. The update goes where the admin form goes,
 * /ws/{workspace}/admin/business_calendars/{id}, with .json and an API key.
 * That is not documented, so it can change without notice. Three things about it:
 * - it wants the whole record: with the holidays alone it answers 500;
 * - it answers with a redirect to a page that does not exist, so a saved
 *   change looks like a 404. Only reading the record back tells;
 * - it drops February 29 without a word.
 */
(function attachFreshservice(root) {
  // Business hours shared by every workspace are listed under workspace 1.
  const GLOBAL_WORKSPACE = { id: '1', name: '' };
  const MAX_WORKSPACES = 15;
  const LEAP_DAY = '02-29';
  const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const SETTINGS = ['name', 'description', 'time_zone', 'is_default', 'workspace_id'];
  const { updates } = root.HolidayApp;

  const entries = {
    read: (entry) => ({ monthDay: root.HolidayApp.compare.monthDayOf(entry.holiday_date), name: String(entry.holiday_name || '') }),
    write: (day) => ({ holiday_date: `--${day.monthDay}`, holiday_name: day.name })
  };
  const unexpected = (text) => root.HolidayApp.errors.tag(new Error(text), 'freshservice');
  const listOf = (record) => (Array.isArray(record.list_of_holidays) ? record.list_of_holidays : []);

  // ---- reading

  /** @returns {object} the shape compare.compare reads, plus the list as Freshservice keeps it */
  function toHours(record) {
    return Object.assign(root.HolidayApp.compare.toHours(record), { timeZone: String(record.time_zone || ''), listed: listOf(record) });
  }

  /** @returns {object[]} the records of an answer */
  function hoursIn(body) {
    if (!Array.isArray(body.business_hours)) throw unexpected('no business hours in the answer');
    return body.business_hours.map(toHours);
  }

  /** @returns {Promise<object[]>} [{ id, name }]; empty on an account without workspaces */
  async function listWorkspaces(client, pace) {
    try {
      const body = await updates.call(client, 'fsWorkspaces', { context: {} }, pace);
      return (body.workspaces || []).map((entry) => ({ id: String(entry.id), name: String(entry.name || entry.id) }));
    } catch (error) {
      if ([403, 404].includes(root.HolidayApp.errors.statusOf(error))) return [];
      throw error;
    }
  }

  /** @returns {Promise<object>} { workspace, hours } or { workspace, error } */
  async function readWorkspace(client, workspace, pace) {
    try {
      return { workspace, hours: hoursIn(await updates.call(client, 'fsWorkspaceHours', { context: { workspace_id: workspace.id } }, pace)) };
    } catch (error) {
      return { workspace, error };
    }
  }

  /** @returns {object[]} each record once, with the name of its own workspace; '' for a shared one */
  function merge(answers) {
    const names = new Map(answers.map((answer) => [answer.workspace.id, answer.workspace.name]));
    const seen = new Map();
    answers.filter((answer) => answer.hours).forEach((answer) => answer.hours.forEach((hours) => {
      const own = names.has(hours.workspaceId) ? names.get(hours.workspaceId) : answer.workspace.name;
      if (!seen.has(hours.id)) seen.set(hours.id, Object.assign({ workspace: own }, hours));
    }));
    return Array.from(seen.values());
  }

  /**
   * Without a workspace the API answers for the primary one only, so every
   * workspace is asked.
   *
   * @param {object} client
   * @param {object} pace see updates.call
   * @returns {Promise<{hours: object[], unread: string[]}>} unread: workspaces that did not answer
   */
  async function readHours(client, pace) {
    const all = await listWorkspaces(client, pace);
    if (!all.length) return { hours: hoursIn(await updates.call(client, 'fsBusinessHours', { context: {} }, pace)), unread: [] };
    const asked = all.slice(0, MAX_WORKSPACES);
    const answers = await Promise.all(asked.concat(GLOBAL_WORKSPACE).map((workspace) => readWorkspace(client, workspace, pace)));
    const hours = merge(answers);
    const failed = answers.filter((answer) => answer.error);
    if (!hours.length && failed.length) throw failed[0].error;
    const unread = failed.map((answer) => answer.workspace.name).concat(all.slice(MAX_WORKSPACES).map((workspace) => workspace.name));
    return { hours, unread: unread.filter(Boolean) };
  }

  // ---- updating

  /** @returns {string} "9:00 am" from "09:00", as the admin form sends it */
  function clock(text) {
    const match = /^(\d{2}):(\d{2})$/.exec(String(text));
    if (!match || Number(match[1]) > 23) throw unexpected(`a time that reads "${text}"`);
    const hour = Number(match[1]);
    return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'am' : 'pm'}`;
  }

  /** @returns {object[]} [{ index: 0 for Sunday, start, end }] */
  function daysOf(record) {
    const days = Object.entries(record.service_desk_hours || {}).map(([name, times]) => ({ index: WEEK.indexOf(name.toLowerCase()), start: times.beginning_of_workday, end: times.end_of_workday }));
    if (!days.length || days.some((day) => day.index < 0)) throw unexpected('a business hour without its days');
    return days;
  }

  /** @returns {string[][]} [["Mar 26", "Good Friday"]] */
  function pairsOf(listed) {
    const days = listed.map(entries.read);
    if (days.some((day) => !day.monthDay)) throw unexpected('a holiday without a date');
    return days.map((day) => [root.HolidayApp.freshdesk.dateText(day.monthDay).replace(' 0', ' '), day.name]);
  }

  /**
   * Everything the admin form sends. A record this app does not understand is
   * refused here, before anything is sent: a gap would change the working hours.
   *
   * @param {object} record a business_hours record
   * @param {object[]} listed the new holidays
   * @returns {object} the body of the update
   */
  function formOf(record, listed) {
    if (!record.name || !record.time_zone) throw unexpected('a business hour without its name or time zone');
    const days = daysOf(record);
    const always = days.length === WEEK.length && days.every((day) => day.start === '00:00' && day.end === '23:59');
    return {
      business_calenders: {      // sic
        name: record.name,
        description: record.description || '',
        time_zone: record.time_zone,
        fullweek: String(always),
        weekdays: JSON.stringify(days.map((day) => String(day.index)).sort()),
        holiday_data: JSON.stringify(pairsOf(listed))
      },
      business_time_data: { working_hours: Object.fromEntries(days.map((day) => [day.index, { beginning_of_workday: clock(day.start), end_of_workday: clock(day.end) }])) }
    };
  }

  /** @returns {object[]} the whole new list, in date order */
  function nextList(listed, remove, add) {
    return updates.nextList(listed, { remove, add: add.filter((day) => day.monthDay !== LEAP_DAY) }, entries);
  }

  const print = (record) => updates.print(listOf(record), entries);
  const settingsOf = (record) => JSON.stringify([SETTINGS.map((name) => record[name]), WEEK.map((day) => (record.service_desk_hours || {})[day])]);

  async function readRecord(client, job, pace) {
    const body = await updates.call(client, 'fsHoursRecord', { context: { hours_id: job.id } }, pace);
    if (!body.business_hours || String(body.business_hours.id) !== job.id) throw unexpected('no business hour in the answer');
    return body.business_hours;
  }

  /** @returns {Promise<void>} nothing: a saved change and a lost one may both answer 404 */
  async function send(client, context, body, pace) {
    try {
      await updates.call(client, 'fsSaveHours', { context, body: JSON.stringify(body) }, pace);
    } catch (error) {
      if ([401, 403, 429].includes(root.HolidayApp.errors.statusOf(error))) throw error;
    }
  }

  function outcomeOf(before, after, next) {
    const same = settingsOf(after) === settingsOf(before);
    if (same && print(after) === updates.print(next, entries)) return 'saved';
    return same && print(after) === print(before) ? 'ignored' : 'different';
  }

  /**
   * Replaces one list, if it is still the one the person was looking at.
   *
   * @returns {Promise<{outcome: string, listed: object[]}>} outcome: 'saved'; 'changed' when somebody
   *   edited it meanwhile (nothing sent); 'ignored' when nothing changed; 'different' when something else did
   */
  async function save(client, job, pace) {
    const before = await readRecord(client, job, pace);
    if (print(before) !== updates.print(job.seen, entries)) return { outcome: 'changed', listed: listOf(before) };
    await send(client, { hours_id: job.id, workspace_id: String(before.workspace_id || GLOBAL_WORKSPACE.id) }, formOf(before, job.next), pace);
    const after = await readRecord(client, job, pace);
    return { outcome: outcomeOf(before, after, job.next), listed: listOf(after) };
  }

  /** @returns {Promise<object[]>} see updates.saveAll */
  function saveAll(client, jobs, pace) {
    return updates.saveAll((job) => save(client, job, pace), jobs, pace.onStep, 'freshservice');
  }

  root.HolidayApp.freshservice = { MAX_WORKSPACES, entries, readHours, formOf, nextList, saveAll };
})(typeof window === 'undefined' ? globalThis : window);
