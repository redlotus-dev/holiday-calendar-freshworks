<img src="https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/app-icon-500x500.png" alt="" width="88" />

# Holiday Calendar

A shared holiday calendar for Freshdesk and Freshservice, with the public
holidays of 246 countries and territories from 2026 to 2030, and of their
states and provinces where they differ. Free and open source.

[![Download the app (.zip)](https://img.shields.io/badge/Download_the_app-.zip-2c5cc5?style=for-the-badge)](https://github.com/redlotus-dev/holiday-calendar-freshworks/releases/latest/download/holiday-calendar-freshworks.zip)

[How to install it](#install) · [All versions](https://github.com/redlotus-dev/holiday-calendar-freshworks/releases)

![The year on one page, with the holidays of São Paulo, Brazil, marked](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/common-1-calendar.png)

## What it does

- Open the app from the left navigation bar and choose country, state and year.
- Click a day to add a holiday, or to tick or remove one. Everybody who opens
  the app sees the change. "Undo" takes the last one back.
- Import your own list from a spreadsheet: download the template, fill it in and
  bring it back as CSV.
- "Open here for the whole team" makes the place on screen the first one
  everybody sees.
- Download the ticked days for Google Calendar or Outlook (.ics) or as a
  spreadsheet (.csv).

| Click a day to add a holiday | Tick what your team takes, download the rest of the year |
| --- | --- |
| ![Adding a city holiday by clicking a day](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/common-2-add-a-holiday.png) | ![The list of holidays with the downloads](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/common-3-list-and-downloads.png) |

The section under the calendar depends on the product:

| Product | What it shows |
| --- | --- |
| Freshservice | The dates to take out of and put into your business hours, compared with the calendar, with a button that updates all the ones you choose. Needs the API key of an admin. |
| Freshdesk | The same comparison and update. Needs the API key of an admin. Without it, the app lists the dates that moved since last year. |

### Importing a list of holidays

1. Choose the country and state that should receive the days, and click "Download
   the template" under the calendar.
2. Fill in one day per line: the date and the name. The two example lines can
   stay, they are never imported.
3. Save it as CSV and click "Choose the CSV file".
4. Check the list and click "Add to the calendar". Until then nothing is saved.
   "Undo" takes the whole import back.

![The import card: the days found in the file, before they are added](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/common-4-import-a-list.png)

- Dates can be written as 2027-01-25, 25/01/2027 or 1/25/2027. When a file does
  not show whether the day or the month comes first, the app asks.
- Days already ticked stay as they are, so the same file can be imported twice.
- A line without a valid date, or outside 2026 to 2030, is left out and listed
  with its number and the reason.
- An Excel workbook (.xlsx) is not read: use Save As and choose CSV.
- The import changes the calendar of the app. To send the days to your business
  hours, click the update button, as below.

### Updating Freshdesk and Freshservice

| Dates to fix | After one click |
| --- | --- |
| ![Freshdesk: the dates to take out and put in, for several teams](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/freshdesk-1-dates-to-fix.png) | ![Freshdesk: updated, with Undo](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/freshdesk-2-updated.png) |
| ![Freshservice: the dates to take out and put in, for several workspaces](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/freshservice-1-dates-to-fix.png) | ![Freshservice: updated, with Undo](https://raw.githubusercontent.com/redlotus-dev/holiday-calendar-freshworks/main/marketplace/screenshots/freshservice-2-updated.png) |

- With several business hours, choose which ones follow this calendar. The app
  starts with all those in the time zone of the default one, and one click
  updates them all, in every workspace.
- They are saved one by one, and both products limit the calls per minute.
  With many teams the app waits when asked and goes on, so keep the page open.
  If it is interrupted, open it again: it shows what is still missing.
- The app lists each date it will take out or put in. Untick what you want to
  leave alone. Dates your team added start unticked.
- If somebody changes the holidays while you are looking, nothing is sent.
- After each update the app reads the business hour again, compares holidays,
  working hours, name and time zone, and tells you if anything else changed.
- "Undo" puts the previous lists back, for every business hour just updated.
- Both keep day and month, not the year. Next year's dates start to count as
  soon as you update, so do it at the turn of the year.
- The calls that save are not in the public documentation of either product,
  and can change without notice. The app then says the update did not work.
- Freshdesk receives only the holidays. Freshservice only accepts the whole
  business hour, so the app sends back the name, time zone and working hours it
  has just read. Do not edit the same business hour in Freshservice while the
  update runs.
- Freshservice does not keep February 29, so the app leaves that day out there.

## Install

From the Freshworks Marketplace, once the listing is live: in Freshdesk or
Freshservice, go to Admin > Apps, search for Holiday Calendar and click Install.
It is free, and new versions reach you there.

Or add it to your own account as a custom app:

1. [Download the zip](https://github.com/redlotus-dev/holiday-calendar-freshworks/releases/latest/download/holiday-calendar-freshworks.zip). Do not unpack it.
2. In your Freshdesk or Freshservice, open the developer portal,
   create a custom app and upload the zip.
3. Publish it with "Promote to Live". The Apps menu does not show a version that
   was only saved for testing.
4. In the product, go to Admin > Apps > Custom, install Holiday Calendar and
   fill in the settings below.

To build the zip yourself, see the
[developer notes](https://github.com/redlotus-dev/holiday-calendar-freshworks/blob/main/docs/development.md).

## Settings

| Setting | What to enter |
| --- | --- |
| Freshdesk API key (optional) | Only in Freshdesk. The key of an admin. Checked when you type it, stored encrypted, never sent to the browser. |
| Freshservice API key (optional) | Only in Freshservice. The key of an admin with access to every workspace you want to keep up to date. Checked when you type it, stored encrypted, never sent to the browser. |
| Who can change the calendar (optional) | E-mail addresses separated by commas. The others can look but not change. Empty means everybody. |
| App language | English, Português (Brasil) or Español, or automatic. |

The list of who can change the calendar guides people in the page. It is not a
security barrier against someone with developer tools: with an API key
set, a user of the app who knows how could change a business hour, and with it
the SLA. Install the app only for people you trust with that.

## About the dates

They come from the open-source `holidays` package, version 0.111 (MIT licence,
in `app/holidays/LICENSE.txt`). Dates marked "estimated" depend on a moon
sighting or an official announcement. City holidays are not included: add them
with a click. Check the official calendar before you plan around a date.

## Licence

MIT, Red Lotus Tecnologia. The holiday dates keep the licence of the package
they come from. Freshdesk and Freshservice are products of
Freshworks Inc., which does not maintain this app.
