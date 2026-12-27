import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { byId, createClient, createDb, day, flush, freshdeskDouble, freshserviceDouble, hoursRecord, loadApp, mountPage, stubFetch } from './helpers/harness.js';

let App;
beforeAll(async () => { App = await loadApp(); });
beforeEach(async () => {
  await loadApp();
  mountPage();
  stubFetch();
});
afterEach(() => vi.restoreAllMocks());

const HOME = { holiday_home: { country: 'BR', region: 'SP' } };
const DAYS = 'holiday_days:BR:SP';
const now = new Date(2026, 11, 26);

async function open(config = {}) {
  const client = createClient(Object.assign({ seed: HOME }, config));
  const ctx = await App.fullpage.start(document, { client, now, wait: async () => {} });
  await flush();
  return { client, ctx };
}
const boxText = () => byId('day').textContent;
const button = (text, within = byId('day')) => Array.from(within.querySelectorAll('button')).find((entry) => entry.textContent === text);
async function add(key, name) {
  day(key).click();
  byId('day').querySelector('input').value = name;
  byId('day').querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await flush();
}
const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
async function choose(id, value) {
  byId(id).value = value;
  byId(id).dispatchEvent(new Event('change'));
  await flush();
}

describe('the calendar', () => {
  it('opens on the team\'s place and next year', async () => {
    await open();
    expect([byId('country').value, byId('region').value, byId('year').value]).toEqual(['BR', 'SP', '2027']);
    expect(document.querySelectorAll('[data-day]')).toHaveLength(365);
    expect(day('2027-07-09').className).toBe('on');
    expect(byId('boot').hasAttribute('hidden')).toBe(true);
    expect(byId('stats').textContent).toMatch(/^Ticked days: \d+, \d+ on working days\. Next: Jan 1/);
  });

  it('adds a holiday on the clicked day and saves it for the team', async () => {
    const { client } = await open();
    await add('2027-01-25', ' City anniversary ');
    expect(day('2027-01-25').className).toBe('on');
    expect(day('2027-01-25').getAttribute('aria-label')).toBe('Monday, January 25, City anniversary, ticked');
    expect(byId('list').textContent).toContain('City anniversary');
    expect(byId('said').textContent).toBe('Added: January 25, City anniversary. Undo');
    expect(client.db.kv[DAYS].own).toEqual([{ d: '2027-01-25', n: 'City anniversary' }]);
    expect(document.activeElement).toBe(day('2027-01-25'));
  });

  it('undoes the change on screen and in the store', async () => {
    const { client } = await open();
    await add('2027-01-25', '');
    expect(client.db.kv[DAYS].own[0].n).toBe('Company day off');
    button('Undo', byId('said')).click();
    await flush();
    expect(day('2027-01-25').className).toBe('');
    expect(client.db.kv[DAYS].own).toEqual([]);
    expect(byId('said').textContent).toBe('');
  });

  it('ticks an optional holiday, unticks a public one and removes an added one', async () => {
    const { client } = await open();
    day('2027-02-09').click();
    button('Tick').click();
    await flush();
    expect(day('2027-02-09').className).toBe('on');
    day('2027-04-21').click();
    button('Remove').click();
    await flush();
    expect(day('2027-04-21').className).toBe('off');
    expect(Object.values(client.db.kv[DAYS].ticks)).toEqual([true, false]);
    await add('2027-06-04', 'Bridge');
    day('2027-06-04').click();
    button('Remove').click();
    await flush();
    expect(client.db.kv[DAYS].own).toEqual([]);
  });

  it('changes a holiday from the list too', async () => {
    const { client } = await open();
    const box = byId('list').querySelector('input');
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    await flush();
    expect(day('2027-01-01').className).toBe('off');
    expect(Object.values(client.db.kv[DAYS].ticks)).toEqual([false]);
    expect(document.activeElement.getAttribute('data-row')).toBe('0');
  });

  it('takes the change back and says why when it cannot be saved', async () => {
    const { client } = await open();
    client.db.fail = { status: 500, message: 'store is down' };
    await add('2027-01-25', 'City');
    expect(day('2027-01-25').className).toBe('');
    expect(byId('notice').textContent).toContain('Your last change was not kept');
    client.db.fail = { status: 429 };
    await add('2027-01-25', 'City');
    expect(byId('notice').textContent).toContain('Too many changes');
  });

  it('shows what a colleague changed meanwhile, but never closes an open box', async () => {
    const { client } = await open();
    client.db.kv[DAYS] = { ticks: {}, own: [{ d: '2027-03-03', n: 'By Bob' }] };
    await add('2027-01-25', 'City');
    expect(day('2027-03-03').className).toBe('on');
    client.db.kv[DAYS].own.push({ d: '2027-03-04', n: 'By Bob' });
    day('2027-05-05').click();
    byId('day').querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    day('2027-05-06').click();
    await flush();
    expect(boxText()).toContain('Thursday, May 6');
  });

  it('works with the keyboard: arrows cross months, Escape closes', async () => {
    await open();
    expect(document.querySelectorAll('[data-day][tabindex="0"]')).toHaveLength(1);
    day('2027-01-30').click();
    press('Escape');
    expect(byId('day').hasAttribute('hidden')).toBe(true);
    ['ArrowRight', 'ArrowRight', 'ArrowDown', 'a'].forEach(press);
    expect(document.activeElement).toBe(day('2027-02-08'));
    day('2027-12-31').click();
    button('×').click();
    press('ArrowDown');
    expect(document.activeElement).toBe(day('2027-12-31'));
  });

  it('closes the box on a second click, a click elsewhere and a scroll', async () => {
    await open();
    const closed = () => byId('day').hasAttribute('hidden');
    day('2027-01-20').click();
    day('2027-01-20').click();
    expect(closed()).toBe(true);
    day('2027-01-20').click();
    byId('list').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(closed()).toBe(true);
    day('2027-01-20').click();
    byId('months').dispatchEvent(new Event('scroll'));
    expect(closed()).toBe(true);
  });

  it('turns one month at a time on narrow pages', async () => {
    await open();
    byId('months').scrollBy = vi.fn();
    byId('turn').querySelector('[data-step="1"]').click();
    byId('turn').click();
    expect(byId('months').scrollBy).toHaveBeenCalledTimes(1);
  });

  it('keeps a typed name as text', async () => {
    await open();
    await add('2027-01-25', '<img src=x>');
    expect(document.querySelector('img')).toBeNull();
    expect(byId('list').textContent).toContain('<img src=x>');
  });
});

describe('who can change it', () => {
  const iparams = { editor_emails: 'boss@acme.com' };

  it('lets the others look only', async () => {
    const { client } = await open({ iparams, seed: Object.assign({ [DAYS]: { ticks: {}, own: [{ d: '2027-01-25', n: 'City' }] } }, HOME) });
    expect(day('2027-01-26').hasAttribute('disabled')).toBe(true);
    expect(byId('list').querySelector('input').hasAttribute('disabled')).toBe(true);
    day('2027-01-25').click();
    expect(boxText()).toContain('City');
    expect(button('Remove')).toBeUndefined();
    expect(byId('hint').textContent).toContain('Only the people chosen by the admin');
    expect(client.db.set).not.toHaveBeenCalled();
  });

  it('matches the address whatever its case', async () => {
    const { ctx } = await open({ iparams: { editor_emails: 'ana@acme.com' } });
    expect(ctx.canEdit).toBe(true);
  });
});

describe('place, year and language', () => {
  it('guesses the country, and lets the team fix the place it opens on', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en', 'en-CA']);
    const { client } = await open({ seed: {} });
    expect(byId('country').value).toBe('CA');
    await choose('country', 'MX');
    expect(byId('make-home').hasAttribute('hidden')).toBe(false);
    byId('make-home').click();
    await flush();
    expect(client.db.kv.holiday_home).toEqual({ country: 'MX', region: '' });
    expect(byId('make-home').hasAttribute('hidden')).toBe(true);
    expect(byId('said').textContent).toContain('Mexico');
    client.db.fail = { status: 500 };
    await choose('country', 'BR');
    expect(byId('country').value).toBe('MX');
    byId('make-home').click();
    await flush();
    expect(byId('notice').hasAttribute('hidden')).toBe(false);
  });

  it('keeps each place\'s changes apart', async () => {
    await open();
    await add('2027-01-25', 'City');
    await choose('region', 'RJ');
    expect(day('2027-01-25').className).toBe('');
    await choose('region', 'SP');
    expect(day('2027-01-25').className).toBe('on');
    await choose('year', '2028');
    expect(document.querySelectorAll('[data-day]')).toHaveLength(366);
  });

  it('shows the last choice when an earlier one answers late', async () => {
    await open();
    ['FR', 'DE', 'JP'].forEach((code) => {
      byId('country').value = code;
      byId('country').dispatchEvent(new Event('change'));
    });
    await flush();
    expect(byId('country').value).toBe('JP');
    expect(day('2027-02-11').className).toBe('on');
  });

  it('keeps the page when a country does not load', async () => {
    await open();
    stubFetch((url) => url.includes('FR.json'));
    await choose('country', 'FR');
    expect([byId('country').value, byId('region').value]).toEqual(['BR', 'SP']);
    expect(byId('notice').textContent).toContain('did not load');
    await choose('country', 'DE');
    expect(byId('notice').hasAttribute('hidden')).toBe(true);
  });

  it('says when a year has no published dates', async () => {
    await open({ seed: { holiday_home: { country: 'LK', region: '' } }, product: 'freshdesk' });
    await choose('year', '2028');
    expect(byId('list').textContent).toContain('no published dates');
    expect(byId('swap-intro').textContent).toContain('no 2027 dates');
    expect(byId('ics').hasAttribute('disabled')).toBe(true);
  });

  it('speaks the language chosen by the admin', async () => {
    await open({ iparams: { app_language: 'Português (Brasil)' } });
    expect(document.querySelector('h1').textContent).toBe('Calendário de feriados');
    expect(byId('list').textContent).toContain('Confraternização Universal');
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('explains a start that failed, in words', async () => {
    const client = createClient();
    client.iparams.get = vi.fn().mockRejectedValue(new Error('Request timed out!'));
    await App.fullpage.start(document, { client, wait: async () => {} });
    expect(byId('notice').textContent).toContain('could not start (Request timed out!)');
    expect(byId('shell').hasAttribute('hidden')).toBe(true);
  });

  it('waits for the platform client', async () => {
    setTimeout(() => { globalThis.app = { initialized: async () => 'client' }; }, 60);
    expect(await (await App.fullpage.whenApp()).initialized()).toBe('client');
    delete globalThis.app;
  });
});

describe('downloads', () => {
  it('writes only the ticked days', async () => {
    const saved = [];
    vi.spyOn(App.files, 'download').mockImplementation((doc, name, type, text) => saved.push([name, text]));
    await open({ iparams: { app_language: 'Español' } });
    byId('ics').click();
    byId('csv').click();
    expect(saved.map((file) => file[0])).toEqual(['feriados-br-sp-2027.ics', 'feriados-br-sp-2027.csv']);
    expect(saved[0][1]).not.toContain('Carnaval');
    expect(saved[0][1].match(/BEGIN:VEVENT/g)).toHaveLength(11);
    expect(saved[1][1].split('\r\n')[0]).toBe('\ufeffFecha;Día de la semana;Feriado;Tipo;Nota');
  });

  it('hands the file to the browser', () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    vi.useFakeTimers();
    App.files.download(document, 'a.ics', 'text/calendar', 'x');
    vi.runAllTimers();
    vi.useRealTimers();
    expect(click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
});

describe('under the calendar, per product', () => {
  const shown = () => ['hours', 'swap'].filter((id) => !byId(id).hasAttribute('hidden'));

  it('compares with the business hours in Freshservice, and follows each change', async () => {
    await open({ routes: { fsBusinessHours: { business_hours: [hoursRecord()] } } });
    expect(shown()).toEqual(['hours']);
    expect(byId('teams').hasAttribute('hidden')).toBe(true);
    expect(byId('hours-result').textContent).toMatch(/^Default: different from Brazil, São Paulo in 2027\. Dates to fix: \d+\.$/);
    expect(byId('hours-lists').textContent).toContain('February 17 Carnaval');
    expect(byId('hours-lists').textContent).not.toContain('February 9 ');
    day('2027-02-09').click();
    button('Tick').click();
    await flush();
    expect(byId('hours-lists').textContent).toContain('February 9 ');
    expect(byId('hours-lists').textContent).toContain('the 2026 date');
  });

  it('lets the reader choose among workspaces and names what it could not read', async () => {
    const all = hoursRecord({ id: 9, name: 'Always', is_default: false, time_zone: 'Lisbon', list_of_holidays: null });
    await open({
      routes: {
        fsWorkspaces: { workspaces: [{ id: 2, name: 'IT' }, { id: 3, name: 'HR' }] },
        fsWorkspaceHours: ({ workspace_id: id }) => (id === '3' ? { reject: { status: 403 } } : { business_hours: [all, hoursRecord()] })
      }
    });
    expect(byId('hours-result').textContent).toMatch(/^Default \(IT\): /);     // Lisbon is not assumed
    byId('teams-all').checked = true;
    byId('teams-all').dispatchEvent(new Event('change'));
    expect(byId('hours-result').textContent).toContain('Always (IT)');
    expect(byId('hours-result').textContent).toContain('Could not be read: HR');
  });

  it('explains a missing key, then reads again', async () => {
    const routes = { fsBusinessHours: { reject: { status: 401 } } };
    await open({ routes });
    expect(byId('hours-result').textContent).toContain('An admin sets it in the app settings');
    expect(byId('notice').hasAttribute('hidden')).toBe(true);
    routes.fsBusinessHours = { business_hours: [] };
    byId('hours-again').click();
    await flush();
    expect(byId('hours-result').textContent).toBe('This account has no business hours yet.');
  });

  describe('Freshservice', () => {
    const saves = (client) => client.calls.filter((call) => call[0] === 'fsSaveHours');
    const save = async () => {
      byId('hours-save').click();
      await flush();
    };
    const two = () => [hoursRecord({ list_of_holidays: [{ holiday_date: '--01-01', holiday_name: 'New Year' }, { holiday_date: '--04-03', holiday_name: 'Good Friday' }] }), hoursRecord({ id: 9, name: 'Night', is_default: false, workspace_id: 3, list_of_holidays: [] })];
    const has = (record, date) => record.list_of_holidays.some((entry) => entry.holiday_date === date);

    it('updates every business hour with one click, keeps the rest, and undoes', async () => {
      const fake = freshserviceDouble(two());
      const before = structuredClone(fake.records);
      const { client } = await open({ routes: fake.routes });
      expect(byId('hours-save').textContent).toBe('Update Freshservice');
      await save();
      expect(saves(client).map((call) => call[1])).toEqual([{ hours_id: '41000000001', workspace_id: '2' }, { hours_id: '9', workspace_id: '3' }]);
      expect(fake.records.map((record) => [has(record, '--03-26'), has(record, '--04-03')])).toEqual([[true, false], [true, false]]);
      expect(fake.records.map(({ list_of_holidays: _, ...rest }) => rest)).toEqual(before.map(({ list_of_holidays: _, ...rest }) => rest));
      expect(byId('hours-said').textContent).toBe('Updated in Freshservice: Default, Night. Undo');     // though it answered 404
      button('Undo', byId('hours-said')).click();
      await flush();
      expect(fake.records).toEqual(before);
    });

    it('says so when the change was not taken, and when the key is refused', async () => {
      const fake = freshserviceDouble(two(), { fsSaveHours: { reject: { status: 404 } } });
      await open({ routes: fake.routes });
      await save();
      expect(byId('hours-said').textContent).toBe('Freshservice did not take the change in: Default, Night. Nothing changed there. The API key must belong to an admin.');
      fake.routes.fsSaveHours = { reject: { status: 401 } };
      mountPage();
      const { client } = await open({ routes: fake.routes });
      await save();
      expect(saves(client)).toHaveLength(1);
      expect(byId('hours-said').textContent).toContain('Freshservice refused the API key');
    });

    it('raises the alarm when the working hours moved', async () => {
      const fake = freshserviceDouble(two().slice(0, 1));
      const put = fake.routes.fsSaveHours;
      fake.routes.fsSaveHours = (context, body) => {
        const answer = put(context, body);
        delete fake.records[0].service_desk_hours.friday;
        return answer;
      };
      await open({ routes: fake.routes });
      await save();
      expect(byId('hours-said').textContent).toContain('Check the holidays and working hours there now');
      expect(button('Undo', byId('hours-said'))).toBeUndefined();
    });

    it('sends nothing over the change of somebody else', async () => {
      const fake = freshserviceDouble(two().slice(0, 1));
      const { client } = await open({ routes: fake.routes });
      fake.records[0].list_of_holidays = fake.records[0].list_of_holidays.concat({ holiday_date: '--08-08', holiday_name: 'By Bob' });
      await save();
      expect(saves(client)).toEqual([]);
      expect(byId('hours-said').textContent).toContain('nothing was sent');
      expect(byId('hours-lists').textContent).toContain('By Bob');
    });

    it('sends nothing for a record it does not understand', async () => {
      const { client } = await open({ routes: freshserviceDouble([hoursRecord({ time_zone: '' })]).routes });
      await save();
      expect(saves(client)).toEqual([]);
      expect(byId('hours-said').textContent).toContain('without its name or time zone');
    });
  });

  describe('Freshdesk', () => {
    const LIST = [
      { name: "New Year's Day", date: 'Jan 01' }, { name: 'Good Friday', date: 'Apr 03' }, { name: "Mother's Day", date: 'May 10' },
      { name: 'Tiradentes', date: 'Apr 21' }, { name: 'Odd', date: 'someday' }
    ];
    const desk = (over) => freshdeskDouble(structuredClone(LIST), over);
    const saves = (client) => client.calls.filter((call) => call[0] === 'fdSaveCalendar');
    const save = async () => {
      byId('hours-save').click();
      await flush();
    };
    const dates = (fake) => fake.calendar.holidays.map((entry) => entry.date);

    it('offers the changes: last year\'s dates ticked, dates of the team not', async () => {
      const { client } = await open({ product: 'freshdesk', routes: desk().routes });
      expect(shown()).toEqual(['hours']);
      expect(byId('hours-title').textContent).toBe('Compare with Freshdesk');
      const lines = Array.from(byId('hours-lists').querySelectorAll('label'), (line) => [line.textContent, line.querySelector('input').checked]);
      expect(lines.slice(0, 3)).toEqual([['April 3 Good Friday (the 2026 date)', true], ["May 10 Mother's Day", false], ['March 26 Good Friday', true]]);
      expect(byId('hours-early').textContent).toContain('2027 dates start to count');
      expect(saves(client)).toEqual([]);
    });

    it('sends the holidays only, keeps the rest, and can undo', async () => {
      const fake = desk();
      const { client } = await open({ product: 'freshdesk', routes: fake.routes });
      await save();
      expect(saves(client)).toHaveLength(1);
      expect(Object.keys(JSON.parse(saves(client)[0][2]))).toEqual(['holidays']);
      expect(dates(fake)).toEqual(['someday', 'Jan 01', 'Mar 26', 'Apr 21', 'May 01', 'May 10', 'Jul 09', 'Sep 07', 'Oct 12', 'Nov 02', 'Nov 15', 'Nov 20', 'Dec 25']);
      expect(byId('hours-said').textContent).toBe('Updated in Freshdesk: General. Undo');
      button('Undo', byId('hours-said')).click();
      await flush();
      expect(fake.calendar.holidays).toEqual(LIST);
      expect(byId('hours-said').textContent).toBe('Back to the previous list: General.');
    });

    it('sends nothing when somebody changed the list meanwhile', async () => {
      const fake = desk();
      const { client } = await open({ product: 'freshdesk', routes: fake.routes });
      fake.calendar.holidays = fake.calendar.holidays.concat({ name: 'By Bob', date: 'Aug 08' });
      await save();
      expect(saves(client)).toEqual([]);
      expect(byId('hours-said').textContent).toContain('nothing was sent');
      expect(byId('hours-lists').textContent).toContain('By Bob');
    });

    it('raises the alarm when Freshdesk keeps something else', async () => {
      const fake = desk();
      fake.routes.fdSaveCalendar = (context, body) => Object.assign(fake.calendar, body, { time_zone: 'UTC' });
      await open({ product: 'freshdesk', routes: fake.routes });
      await save();
      expect(byId('hours-said').textContent).toContain('is not what was sent');
      expect(button('Undo', byId('hours-said'))).toBeUndefined();
    });

    it('explains a refused save, and an update with nothing ticked', async () => {
      const { client } = await open({ product: 'freshdesk', routes: desk({ fdSaveCalendar: { reject: { status: 403 } } }).routes });
      await save();
      expect(byId('hours-said').textContent).toContain('must be the key of an admin');
      byId('hours-lists').querySelectorAll('input').forEach((box) => { box.checked = false; });
      await save();
      expect(byId('hours-said').textContent).toContain('No date is ticked');
      expect(saves(client)).toHaveLength(1);
    });

    it('offers no update to people who cannot change the calendar', async () => {
      await open({ product: 'freshdesk', routes: desk().routes, iparams: { editor_emails: 'boss@acme.com' } });
      expect(byId('hours-save').hasAttribute('hidden')).toBe(true);
      expect(byId('hours-lists').querySelector('input')).toBeNull();
      expect(byId('hours-lists').textContent).toContain('March 26 Good Friday');
    });

    it('without a key, lists what moved since last year', async () => {
      await open({ product: 'freshdesk', routes: { fdBusinessHours: { reject: { status: 401 } } } });
      expect(shown()).toEqual(['hours', 'swap']);
      expect(byId('hours-result').textContent).toContain('Freshdesk refused the API key');
      expect(byId('hours-save').hasAttribute('hidden')).toBe(true);
      expect(byId('swap-lists').textContent).toContain('April 3 Good Friday');
      expect(byId('swap-lists').textContent).toContain('March 26 Good Friday');
    });

    it('does not take an answer without holidays for an empty list', async () => {
      await open({ product: 'freshdesk', routes: desk({ fdCalendar: { id: 68 } }).routes });
      expect(byId('hours-result').textContent).toContain('did not answer as expected');
      expect(byId('hours-save').hasAttribute('hidden')).toBe(true);
    });

    describe('with many teams', () => {
      /** @returns {object} an account with one calendar per name */
      function account(names, limit = Infinity) {
        const calendars = names.map((name, index) => ({ id: index + 1, name, time_zone: name === 'Lisbon' ? 'Lisbon' : 'Brasilia', default: !index, holidays: index ? [] : structuredClone(LIST) }));
        const find = (context) => calendars.find((entry) => String(entry.id) === context.calendar_id);
        const meter = { left: limit };
        const spend = (answer) => {
          meter.left -= 1;
          return meter.left < 0 ? { reject: { status: 429, headers: { 'retry-after': '7' } } } : answer;
        };
        const routes = {
          fdBusinessHours: (context) => spend(calendars.map((entry) => ({ id: entry.id, name: entry.name, time_zone: entry.time_zone, is_default: entry.default })).slice((context.page - 1) * 100, context.page * 100)),
          fdCalendar: (context) => spend(find(context)),
          fdSaveCalendar: (context, body) => spend(Object.assign(find(context), structuredClone(body)))
        };
        return { calendars, routes, meter };
      }
      const has = (calendar, date) => calendar.holidays.some((entry) => entry.date === date);
      const boxes = () => Array.from(byId('teams-list').querySelectorAll('input'));

      it('updates every chosen team with one click, and undoes them all', async () => {
        const fake = account(['General', 'support team', 'Lisbon']);
        const { client } = await open({ product: 'freshdesk', routes: fake.routes });
        expect(boxes().map((box) => box.checked)).toEqual([true, true, false]);     // another time zone is not assumed
        expect(byId('teams-all').indeterminate).toBe(true);
        expect(byId('teams-list').textContent).toContain('Lisbon (Lisbon, dates to fix: 11)');
        expect(byId('hours-lists').textContent).toContain('April 21 Tiradentes\' Day (for 1 of 2)');
        await save();
        expect(saves(client)).toHaveLength(2);
        expect(fake.calendars.map((entry) => has(entry, 'Mar 26'))).toEqual([true, true, false]);
        expect(fake.calendars[0].holidays.filter((entry) => entry.date === 'Apr 21')).toEqual([{ name: 'Tiradentes', date: 'Apr 21' }]);
        expect(byId('hours-said').textContent).toBe('Updated in Freshdesk: General, support team. Undo');
        expect(byId('teams-list').textContent).toContain('support team (up to date)');
        button('Undo', byId('hours-said')).click();
        await flush();
        expect(fake.calendars.map((entry) => entry.holidays)).toEqual([LIST, [], []]);
      });

      it('follows the boxes: all, none, one', async () => {
        const fake = account(['General', 'support team', 'Lisbon']);
        await open({ product: 'freshdesk', routes: fake.routes });
        const all = byId('teams-all');
        all.checked = true;
        all.dispatchEvent(new Event('change'));
        expect(boxes().every((box) => box.checked)).toBe(true);
        all.checked = false;
        all.dispatchEvent(new Event('change'));
        expect(byId('hours-result').textContent).toBe('Choose at least one business hour.');
        expect(byId('hours-save').hasAttribute('hidden')).toBe(true);
        boxes()[1].checked = true;
        boxes()[1].dispatchEvent(new Event('change', { bubbles: true }));
        await save();
        expect(fake.calendars.map((entry) => has(entry, 'Mar 26'))).toEqual([false, true, false]);
      });

      it('goes on when one team fails, says which, and undoes only the others', async () => {
        const fake = account(['General', 'A', 'B']);
        const write = fake.routes.fdSaveCalendar;
        fake.routes.fdSaveCalendar = (context, body) => (context.calendar_id === '2' ? { reject: { status: 500 } } : write(context, body));
        await open({ product: 'freshdesk', routes: fake.routes });
        fake.calendars[2].holidays = [{ name: 'By Bob', date: 'Aug 08' }];
        await save();
        const said = byId('hours-said').textContent;
        expect(said).toContain('Updated in Freshdesk: General.');
        expect(said).toContain('nothing was sent to: B.');
        expect(said).toContain('Not updated: A.');
        button('Undo', byId('hours-said')).click();
        await flush();
        expect(fake.calendars.map((entry) => entry.holidays)).toEqual([LIST, [], [{ name: 'By Bob', date: 'Aug 08' }]]);
      });

      it('stops asking once the key is refused', async () => {
        const fake = account(['General', 'A', 'B']);
        fake.routes.fdSaveCalendar = { reject: { status: 403 } };
        const { client } = await open({ product: 'freshdesk', routes: fake.routes });
        await save();
        expect(saves(client)).toHaveLength(1);
        expect(byId('hours-said').textContent).toContain('Not updated: General, A, B. Freshdesk refused the API key');
      });

      it('reads past the first page and waits out the limit per minute', async () => {
        const fake = account(Array.from({ length: 130 }, (_, index) => `Team ${index + 1}`), 50);
        const waits = [];
        const wait = async (ms) => {
          waits.push([ms, byId('hours-result').textContent]);
          fake.meter.left = 50;
        };
        const client = createClient({ product: 'freshdesk', seed: HOME, routes: fake.routes });
        await App.fullpage.start(document, { client, now, wait });
        for (let index = 0; index < 20; index += 1) await flush();
        expect(boxes()).toHaveLength(130);
        expect(waits[0]).toEqual([7000, 'Freshdesk limits the calls per minute. Going on in 7 seconds; keep this page open.']);
        byId('hours-save').click();
        for (let index = 0; index < 60; index += 1) await flush();
        expect(fake.calendars.every((entry) => has(entry, 'Mar 26'))).toBe(true);
        expect(byId('hours-said').textContent).toBe('Updated in Freshdesk: 130 business hours. Undo');
      });

      it('gives up on a limit that never ends, and names a team it could not read', async () => {
        await open({ product: 'freshdesk', routes: { fdBusinessHours: { reject: { status: 429 } } } });
        expect(byId('hours-result').textContent).toContain('too many requests');
        mountPage();
        const fake = account(['General', 'A']);
        const read = fake.routes.fdCalendar;
        fake.routes.fdCalendar = (context) => (context.calendar_id === '2' ? { reject: { status: 404 } } : read(context));
        await open({ product: 'freshdesk', routes: fake.routes });
        expect(byId('hours-result').textContent).toContain('Could not be read: A.');
      });
    });

    it('reads both ways of writing a date', () => {
      expect(['Feb 09', 'feb 9', '2027-02-09', undefined].map(App.freshdesk.monthDayOf)).toEqual(['02-09', '02-09', '', '']);
      expect(App.freshdesk.dateText('02-09')).toBe('Feb 09');
    });
  });

  it('still works when the store starts empty and the person is unknown', async () => {
    const { ctx } = await open({ data: {}, db: createDb() });
    expect(ctx.canEdit).toBe(true);
    expect(ctx.place.country).toBe('US');
  });
});
