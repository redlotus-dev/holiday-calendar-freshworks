/**
 * HolidayApp.freshdesk - reads and updates the holidays of Freshdesk's
 * business hours.
 *
 * GET and PUT /api/v2/admin/business_calendars/{id} are not in Freshdesk's
 * public documentation, so they can change without notice. Every answer is
 * checked, and every update is read back.
 */
(function attachFreshdesk(root) {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const PAGE = 100;
  const MAX_PAGES = 5;
  const READ_AT_ONCE = 5;
  const SETTINGS = ['name', 'description', 'time_zone', 'default', 'channel_business_hours'];
  const { updates } = root.HolidayApp;

  /** @returns {string} MM-DD from "Feb 09", '' when it is something else */
  function monthDayOf(text) {
    const match = /^([a-z]{3}) (\d{1,2})$/i.exec(String(text ?? '').trim());
    const month = match ? MONTHS.findIndex((name) => name.toLowerCase() === match[1].toLowerCase()) + 1 : 0;
    return month ? `${String(month).padStart(2, '0')}-${match[2].padStart(2, '0')}` : '';
  }

  /** @returns {string} "Feb 09" from MM-DD */
  function dateText(monthDay) {
    return `${MONTHS[Number(monthDay.slice(0, 2)) - 1]} ${monthDay.slice(3)}`;
  }

  const entries = {
    read: (entry) => ({ monthDay: monthDayOf(entry.date), name: String(entry.name || '') }),
    write: (day) => ({ name: day.name, date: dateText(day.monthDay) })
  };
  const unexpected = (text) => root.HolidayApp.errors.tag(new Error(text), 'freshdesk');

  async function readCalendar(client, id, pace) {
    const body = await updates.call(client, 'fdCalendar', { context: { calendar_id: String(id) } }, pace);
    if (!Array.isArray(body.holidays)) throw unexpected('no holidays in the answer');
    return body;
  }

  /** @returns {object} the shape compare.compare reads, plus the list as Freshdesk keeps it */
  function toHours(record, calendar) {
    return {
      id: String(record.id),
      name: String(record.name || record.id),
      isDefault: Boolean(record.is_default),
      timeZone: String(record.time_zone || ''),
      listed: calendar.holidays,
      holidays: calendar.holidays.map(entries.read).filter((entry) => entry.monthDay)
    };
  }

  /** @returns {Promise<object[]>} every business hour of the account */
  async function readRecords(client, pace, page = 1) {
    const records = await updates.call(client, 'fdBusinessHours', { context: { page: String(page) } }, pace);
    if (!Array.isArray(records)) throw unexpected('no business hours in the answer');
    if (records.length < PAGE || page >= MAX_PAGES) return records;
    return records.concat(await readRecords(client, pace, page + 1));
  }

  async function readOne(client, record, pace) {
    try {
      return { record, hours: toHours(record, await readCalendar(client, record.id, pace)) };
    } catch (error) {
      return { record, error };
    }
  }

  /**
   * @param {object} client
   * @param {object} pace see updates.call
   * @returns {Promise<{hours: object[], unread: string[]}>} unread: the ones that did not answer
   */
  async function readHours(client, pace) {
    const records = await readRecords(client, pace);
    const answers = [];
    for (let index = 0; index < records.length; index += READ_AT_ONCE) {
      const some = records.slice(index, index + READ_AT_ONCE);
      answers.push(...await Promise.all(some.map((record) => readOne(client, record, pace))));
    }
    const failed = answers.filter((answer) => answer.error);
    if (failed.length && failed.length === answers.length) throw failed[0].error;
    return { hours: answers.filter((answer) => answer.hours).map((answer) => answer.hours), unread: failed.map((answer) => String(answer.record.name)) };
  }

  /** @returns {object[]} the whole new list, in date order */
  function nextList(listed, remove, add) {
    return updates.nextList(listed, { remove, add }, entries);
  }

  const print = (list) => updates.print(list, entries);
  const settingsOf = (calendar) => JSON.stringify(SETTINGS.map((name) => calendar[name]));

  /**
   * Replaces one list, if it is still the one the person was looking at.
   *
   * @param {object} client
   * @param {object} job { id, seen: the list on screen, next: the list to save }
   * @param {object} pace see updates.call
   * @returns {Promise<{outcome: string, listed: object[]}>} outcome: 'saved'; 'changed' when somebody
   *   edited it meanwhile (nothing sent); 'different' when Freshdesk kept something else
   */
  async function save(client, job, pace) {
    const before = await readCalendar(client, job.id, pace);
    if (print(before.holidays) !== print(job.seen)) return { outcome: 'changed', listed: before.holidays };
    await updates.call(client, 'fdSaveCalendar', { context: { calendar_id: job.id }, body: JSON.stringify({ holidays: job.next }) }, pace);
    const after = await readCalendar(client, job.id, pace);
    const kept = print(after.holidays) === print(job.next) && settingsOf(after) === settingsOf(before);
    return { outcome: kept ? 'saved' : 'different', listed: after.holidays };
  }

  /** @returns {Promise<object[]>} see updates.saveAll */
  function saveAll(client, jobs, pace) {
    return updates.saveAll((job) => save(client, job, pace), jobs, pace.onStep, 'freshdesk');
  }

  root.HolidayApp.freshdesk = { entries, monthDayOf, dateText, readHours, nextList, saveAll };
})(typeof window === 'undefined' ? globalThis : window);
