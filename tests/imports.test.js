import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { byId, createClient, day, flush, freshdeskDouble, loadApp, mountPage, readJson, stubFetch } from './helpers/harness.js';

let App;
const years = [2026, 2027, 2028, 2029, 2030];
beforeAll(async () => { App = await loadApp(); });
const read = (text, order = 'day') => App.imports.read(text, { order, years });
const found = (text, order) => read(text, order).entries.map((entry) => [entry.iso, entry.name]);
const bytes = (text) => new TextEncoder().encode(text).buffer;

describe('reading a file', () => {
  it('reads the three separators, quotes and any order of columns', () => {
    const expected = [['2027-01-25', 'City; "the" day'], ['2027-06-04', 'Bridge']];
    expect(found('Date,Holiday\r\n2027-01-25,"City; ""the"" day"\r\n2027-06-04,Bridge\r\n')).toEqual(expected);
    expect(found('Data;Feriado\n25/01/2027;"City; ""the"" day"\n04/06/2027;Bridge')).toEqual(expected);
    expect(found('Nombre\tFecha\rCity; "the" day\t2027/1/25\rBridge\t4.6.27\r')).toEqual(expected);
  });

  it('reads the template however it was saved, and counts lines as the program shows them', () => {
    // Excel drops the first line and rewrites the dates; others keep both.
    expect(found('Data,Feriado\r\n25/01/27,Exemplo: x\r\n26/01/27,Santos\r\n04/06/27,"Emenda; Corpus Christi, SP"\r\n')).toEqual([['2027-01-26', 'Santos'], ['2027-06-04', 'Emenda; Corpus Christi, SP']]);
    expect(read('sep=;\r\nData;Feriado\r\n2027-01-26;Santos\r\nx;y')).toMatchObject({ entries: [{ iso: '2027-01-26' }], unread: [{ line: 4 }] });
    expect(found('sep=,;\nData,Feriado\n2027-01-26,Santos')).toEqual([['2027-01-26', 'Santos']]);
  });

  it('writes a template Excel opens in two columns on any computer', () => {
    ['en', 'pt-BR', 'es'].forEach((locale) => {
      const texts = readJson(`app/locales/${locale}.json`);
      const file = App.files.template([['csv.date', 'csv.holiday'], ['import.exampleCity', 'import.exampleCompany']].map((row) => row.map((name) => texts[name])));
      expect(file).toMatch(/^sep=;\r\n[\x20-\x7e]+\r\n[\x20-\x7e]+\r\n$/);      // no accents: see files.template
      expect(read(`x;y\n2027-01-01;${texts['import.exampleCity']}\n2027-01-01;${texts['import.exampleCompany']}`).examples).toBe(2);
    });
  });

  it('reads a list without a header, and one with a header it does not know', () => {
    expect(found('2027-01-25,City')).toEqual([['2027-01-25', 'City']]);
    expect(found('Dia;Motivo\n25/01/2027;City')).toEqual([['2027-01-25', 'City']]);
  });

  it('reads what the app itself downloads', () => {
    const table = [['Date', 'Weekday', 'Holiday', 'Type', 'Note'], ['2027-01-25', 'Monday', '=1+1', 'x', '']];
    const { text } = App.imports.decode(bytes(App.files.csv(table, ',')));
    expect(found(text)).toEqual([['2027-01-25', '=1+1']]);
  });

  it('takes the order from the dates that prove it, whatever the reader is used to', () => {
    expect(found('Date,Holiday\n3/4/2027,A\n1/25/2027,B', 'day')[0][0]).toBe('2027-03-04');
    expect(found('Date,Holiday\n3/4/2027,A\n25/1/2027,B', 'month')[0][0]).toBe('2027-04-03');
    expect(read('Date,Holiday\n3/4/2027,A\n25/1/2027,B').open).toBe(false);
  });

  it('asks when no date proves the order, and not when it makes no difference', () => {
    expect(read('Date,Holiday\n3/4/2027,A')).toMatchObject({ open: true, order: 'day' });
    expect(found('Date,Holiday\n3/4/2027,A', 'month')[0][0]).toBe('2027-03-04');
    expect(read('Date,Holiday\n5/5/2027,A').open).toBe(false);
    expect(read('Date,Holiday\n2027-04-03,A').open).toBe(false);
  });

  it('names the line and the reason of what it cannot use', () => {
    const { entries, unread } = read(`Date,Holiday\n2027-02-29,A\n\nsoon,B\n,C\n2031-01-01,D\n2027-01-25,${'x'.repeat(81)}\n2028-02-29,E`);
    expect(unread.map((entry) => [entry.line, entry.reason])).toEqual([[2, 'badDate'], [4, 'badDate'], [5, 'badDate'], [6, 'badYear'], [7, 'longName']]);
    expect(entries.map((entry) => entry.iso)).toEqual(['2028-02-29']);
  });

  it('skips the example lines of the template in the three languages', () => {
    expect(read('Date,Holiday\n2027-01-25,Example: a\n2027-01-25,exemplo: b\n2027-01-25,Ejemplo: c\n2027-01-25,Exemplar')).toMatchObject({ examples: 3, entries: [{ name: 'Exemplar' }] });
  });

  it('reads accents from every encoding Excel uses, and refuses a workbook', () => {
    const windows = Uint8Array.from([...'25/01/2027;S', 0xe3, ...'o Paulo'].map((char) => (typeof char === 'string' ? char.charCodeAt(0) : char)));
    expect(App.imports.decode(windows.buffer).text).toBe('25/01/2027;São Paulo');
    expect(App.imports.decode(bytes('\ufeffSão')).text).toBe('São');
    expect(App.imports.decode(Uint8Array.from([0x53, 0x8b, 0x6f, 0x20, 0x8d]).buffer).text).toBe('São ç');      // Mac
    expect(App.imports.decode(Uint8Array.from([0x50, 0x4b, 3, 4, 20]).buffer).problem).toBe('excel');
    expect(App.imports.decode(new ArrayBuffer(200001)).problem).toBe('tooBig');
  });

  it('finishes quickly on a file made of quotes', () => {
    const start = Date.now();
    read('"'.repeat(100000));
    read(`Date,Holiday\n${'"a,'.repeat(60000)}`);
    expect(Date.now() - start).toBeLessThan(3000);
  });
});

describe('importing on the page', () => {
  const DAYS = 'holiday_days:BR:SP';
  const saved = [];
  beforeEach(async () => {
    await loadApp();
    mountPage();
    stubFetch();
    saved.length = 0;
    vi.spyOn(App.files, 'download').mockImplementation((doc, name, type, text) => saved.push([name, text]));
  });
  afterEach(() => vi.restoreAllMocks());

  async function open(config = {}) {
    const client = createClient(Object.assign({ seed: { holiday_home: { country: 'BR', region: 'SP' } } }, config));
    await App.fullpage.start(document, { client, now: new Date(2026, 11, 26), wait: async () => {} });
    await flush();
    return client;
  }
  async function pick(name, content) {
    const buffer = typeof content === 'string' ? bytes(content) : content;
    const input = byId('import-file');
    Object.defineProperty(input, 'files', { configurable: true, value: [{ name, arrayBuffer: async () => { if (!buffer) throw new Error('gone'); return buffer; } }] });
    input.dispatchEvent(new Event('change'));
    await flush();
  }
  const visible = (id) => !byId(id).hasAttribute('hidden');
  const result = () => byId('import-result').textContent;

  it('gives a template that comes back with only its examples', async () => {
    await open({ iparams: { app_language: 'Português (Brasil)' } });
    byId('import-template').click();
    expect(saved[0]).toEqual(['modelo-feriados.csv', 'sep=;\r\nData;Feriado\r\n2027-01-25;Exemplo: feriado municipal\r\n2027-12-24;Exemplo: folga da empresa\r\n']);
    await pick('modelo-feriados.csv', saved[0][1]);
    expect(result()).toBe('modelo-feriados.csv não tem nenhum dia novo para Brasil, São Paulo.');
    expect(byId('import-lists').textContent).toBe('Linhas de exemplo deixadas de fora: 2.');
    expect(visible('import-add')).toBe(false);
  });

  it('shows the list first, saves it in one go, and undoes it in one go', async () => {
    const client = await open();
    await pick('days.csv', 'Date,Holiday\n2027-12-24,\n2027-01-25,City day\n2027-01-01,New Year\n2027-02-09,Carnaval\n2027-01-25,Again\n2027-13-01,Bad');
    expect(result()).toBe('New days in days.csv for Brazil, São Paulo: 3.');
    expect(Array.from(byId('import-lists').querySelectorAll('li'), (line) => line.textContent)).toEqual([
      'January 25, 2027 City day', 'February 9, 2027 Carnaval', 'December 24, 2027 Company day off', 'Line 7: “2027-13-01” is not a date.'
    ]);
    expect(byId('import-lists').textContent).toContain('Already ticked in the calendar: 2.');
    expect(client.db.set).not.toHaveBeenCalled();
    byId('import-add').click();
    await flush();
    expect(client.db.set).toHaveBeenCalledTimes(1);
    expect(client.db.kv[DAYS]).toEqual({ ticks: { 'Carnaval|2': true }, own: [{ d: '2027-01-25', n: 'City day' }, { d: '2027-12-24', n: 'Company day off' }] });
    expect(['2027-01-25', '2027-02-09', '2027-12-24'].map((key) => day(key).className)).toEqual(['on', 'on', 'on']);
    expect([result(), visible('import-add'), byId('said').textContent]).toEqual(['', false, 'Imported from days.csv. New days: 3. Undo']);
    byId('said').querySelector('button').click();
    await flush();
    expect(client.db.kv[DAYS]).toEqual({ ticks: {}, own: [] });
  });

  it('adds nothing the second time', async () => {
    await open();
    const file = 'Date,Holiday\n2027-01-25,City day';
    await pick('days.csv', file);
    byId('import-add').click();
    await flush();
    await pick('days.csv', file);
    expect(result()).toBe('days.csv has no new day for Brazil, São Paulo.');
  });

  it('follows the order the reader chooses', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    await open();
    await pick('days.csv', 'Date,Holiday\n3/4/2027,A');
    expect([visible('import-order'), byId('import-first').value]).toEqual([true, 'month']);
    expect(byId('import-lists').textContent).toContain('March 4, 2027');
    byId('import-first').value = 'day';
    byId('import-first').dispatchEvent(new Event('change'));
    expect(byId('import-lists').textContent).toContain('April 3, 2027');
  });

  it('checks the list again for another place, and opens the year of the file', async () => {
    const client = await open();
    await pick('days.csv', 'Date,Holiday\n2028-07-10,Bridge');
    byId('country').value = 'JP';
    byId('country').dispatchEvent(new Event('change'));
    await flush();
    expect(result()).toBe('New days in days.csv for Japan: 1.');
    byId('import-add').click();
    await flush();
    expect(byId('year').value).toBe('2028');
    expect(day('2028-07-10').className).toBe('on');
    expect(client.db.kv['holiday_days:JP:all'].own).toHaveLength(1);
  });

  it('explains a file it cannot use, and forgets one that was cancelled', async () => {
    await open();
    await pick('days.xlsx', Uint8Array.from([0x50, 0x4b, 3, 4]).buffer);
    expect(result()).toContain('days.xlsx is an Excel workbook');
    await pick('days.csv', '\n');
    expect(result()).toBe('days.csv has no lines to import.');
    await pick('days.csv', null);
    expect(result()).toBe('days.csv could not be read (gone). Choose it again.');
    const many = years.flatMap((year) => Array.from({ length: 360 }, (_, index) => `${new Date(Date.UTC(year, 0, index + 1)).toISOString().slice(0, 10)},Day off`));
    await pick('days.csv', many.join('\n'));
    expect([result(), visible('import-add')]).toEqual(['The days in days.csv do not fit in the calendar of Brazil, São Paulo. Import a shorter list.', false]);
    byId('import-cancel').click();
    expect([result(), byId('import-lists').childNodes.length, visible('import-cancel')]).toEqual(['', 0, false]);
  });

  it('takes the days back when the save fails', async () => {
    const client = await open();
    await pick('days.csv', 'Date,Holiday\n2027-01-25,City day');
    client.db.fail = { status: 500, message: 'no store' };
    byId('import-add').click();
    await flush();
    expect(day('2027-01-25').className).toBe('');
    expect(byId('notice').textContent).toContain('no store');
  });

  it('is not offered to somebody who cannot change the calendar', async () => {
    await open({ iparams: { editor_emails: 'boss@acme.com' } });
    expect(visible('import')).toBe(false);
  });

  it('sends the imported day to the help desk with the next update', async () => {
    const fake = freshdeskDouble([]);
    await open({ product: 'freshdesk', routes: fake.routes });
    await pick('days.csv', 'Date,Holiday\n2027-01-25,City day');
    byId('import-add').click();
    await flush();
    byId('hours-save').click();
    await flush();
    expect(fake.calendar.holidays).toContainEqual({ date: 'Jan 25', name: 'City day' });
  });
});
