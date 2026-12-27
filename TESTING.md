# Test on real accounts

Done on 2026-12-26 with `fdk run`, in Freshdesk only: read, update and undo,
with one business hour and with two at once. The wait at the limit of calls per
minute was only tested with a simulated account.
Freshservice, same day: the key check, the comparison, scrolling, and an update
with its undo, with one business hour and with two at once. After the undo both
were identical to before, including the order of the holidays.
Freshdesk was repeated after the two products started to share `lib/updates.js`.
Freshdesk and Freshservice on 2026-12-27, with the published custom app
installed: it opens from the Apps menu and scrolls, a holiday added there
survives a reload and so does removing it, and it reads the business hours with
the installed key. Update and undo: Freshservice with one business hour (8 dates
in), Freshdesk with two in one save. After the undo each record was identical
to before.
Not done yet: a second Freshservice workspace, importing the .ics, and a second
person looking at the same calendar.
For each product: `fdk run`, choose the product's module and
account, install at `/custom_configs`, then open the app with `?dev=true`.

1. Freshservice: a wrong key is refused on the install page; the right one is accepted.
2. Freshservice: the comparison lists the holidays typed in Business Hours, in a second workspace too.
   Update one, compare its working hours in Admin > Global Settings > Business Hours, then Undo.
3. Freshdesk: the install page shows only its own key field. Note the holidays and the number of groups of the business hour, update it,
   and check both in Admin > Team > Business Hours. The groups must be the same. Then Undo.
4. All: click a day, add a name, reload. The day is still there, and a second person sees it.
5. All: Undo, the two downloads (import the .ics into Google Calendar and Outlook), and a narrow window.
6. All: download the import template, fill it in with Excel, Google Sheets and Numbers, save it as CSV and import it.
   Check the names with accents, the list before adding, one Undo for the whole file, and the new days in the comparison.
7. All: set yourself under "Who can change the calendar" and check that you can, and that a second person cannot.
