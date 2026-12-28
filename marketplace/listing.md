# Marketplace listing (public app)

Copy for the Freshworks Developer Portal. The custom app of the same name is a
separate app there: do not upload this listing's zip to it.

## Pricing

Free. Leave "Paid" unselected. A paid app cannot be made free later without a new name.

## App information

Name: Holiday Calendar

Products: Freshdesk (`support_ticket`) and Freshservice (`service_ticket`)

Short description (75 characters; the limit is 100):

> Shared holiday calendar that shows which dates to fix in your business hours

Overview:

**Problem**
Freshdesk and Freshservice keep the day and the month of each holiday, not the
year. Good Friday and Carnival move, so every year somebody changes the dates by
hand in each set of business hours. If nobody does, the team is off and the SLA
clock keeps running.

**Solution**
Holiday Calendar is a full page app, opened from the left navigation bar:

- **The year on one page:** public holidays of 246 countries and territories
  from 2026 to 2030, and of their states and provinces where they differ.
- **Your own days:** click a day to add or remove a holiday, or import a list
  from a CSV template. Everybody who opens the app sees the change.
- **Dates to fix:** the app compares the calendar with the holidays in your
  business hours and lists what to take out and what to put in.
- **One click to update:** it updates every business hour you choose, reads each
  one again to check it, and offers Undo.
- **Take it with you:** download the days for Google Calendar or Outlook (.ics)
  or as a spreadsheet (.csv).

Comparing and updating need the API key of an admin. Without a key, the calendar,
the import and the downloads still work.

**Your data stays in your account.** The app calls only your own Freshdesk or
Freshservice. Nothing is sent to Red Lotus or to any third party. The app is free,
in English, Portuguese and Spanish.

Categories: Productivity, Utility & Workflows > Utility Tools; Ticketing & Automation >
SLA & Escalation Management.

## Media and installation

- Icon: `app-icon-500x500.png` (drawn from `app-icon.svg`)
- Screenshots (1600x1000, from the app itself, with sample teams):
  - Common: `common-1-calendar.png`, `common-2-add-a-holiday.png`,
    `common-3-list-and-downloads.png`, `common-4-import-a-list.png`
  - support_ticket: `freshdesk-1-dates-to-fix.png`, `freshdesk-2-updated.png`
  - service_ticket: `freshservice-1-dates-to-fix.png`, `freshservice-2-updated.png`
- Video link and Specification/Demo video (0:58, 16:9): https://youtu.be/udFZDn4k5aM
- Installation instructions: paste `installation-instructions.txt`

## Support

- Support email: info@redlotus.com.br
- Alternate email: the same one as in the other Red Lotus listings
- Support URL: https://redlotus.com.br/en/contact
- Privacy policy: https://redlotus.com.br/en/solutions/holiday-calendar-privacy
- Terms of use: https://redlotus.com.br/en/solutions/holiday-calendar-terms

## Privacy and security

Match the privacy policy. Each answer box holds 500 characters.

- AI or GenAI features: No
- Collects / processes end-user data: Yes
  - What: the email address and language of the signed-in user, and the admin's
    list of email addresses that may change the calendar.
  - Purpose: to offer changes only to the people on that list, and to show the
    app in the user's language. The comparison happens in the browser.
- Stores end-user data: Yes, only the admin's list of email addresses, as an
  installation setting kept by Freshworks. The app's storage holds the default
  place, the ticked days, and the dates and names of added holidays. It does not
  record who changed what.
  - Countries: Australia, Germany, India, United Arab Emirates, United States
    (Freshworks' hosting regions; Germany stands for the EEA)
  - Purpose: to keep the team's shared calendar and to know who is offered the
    buttons that change it.
- Shared with third parties: No
- Transfers data out of the EEA: No (Red Lotus receives no data)
- Export: No end-user data. The holidays can be downloaded as .ics and .csv.
- Logs contain end-user data: No. The app logs nothing.
- Data deleted on uninstall: Yes, the app's storage and settings. Holidays
  already saved in the business hours are the customer's data and stay.
- Custom retention period: No
- Encrypted at rest: Not applicable (Red Lotus runs no storage)
- Encrypted in transit: Yes. HTTPS through request templates, pinned to the
  account's own domain. The API key is a secure installation parameter.
- OWASP: Yes, as it applies to a client app: no secrets in client code, every
  call pinned to the account's domain, no third-party scripts, text written to
  the page as text and not HTML, nothing logged.

## Reviewer note

> Holiday Calendar is a free full page app for Freshdesk and Freshservice. After
> installing, open it from the Apps icon in the left navigation bar. The calendar,
> the CSV import and the downloads work without a key. To test the comparison and
> the update, enter the API key of an admin on the install page; a wrong key is
> refused there. Undo puts the previous holidays back while the page is open.
>
> Two things we want to state plainly:
>
> 1. The public API of both products has no call that saves holidays. The update
> uses the addresses behind the Admin pages: in Freshdesk GET and PUT
> /api/v2/admin/business_calendars/{id}, and in Freshservice PUT
> /ws/{workspace}/admin/business_calendars/{id}.json. The app compares the record
> with the one on screen before saving, sends nothing if it changed, reads it back
> afterwards, and tells the user if anything differs. If there is a supported call
> for this, please tell us and we will move to it.
>
> 2. "Who can change the calendar" hides the buttons from everybody else. It is
> not a security barrier: with a key saved, a user of the app with developer tools
> could invoke the update. The writes are limited to business hours on the
> account's own domain. The README, the terms and the install page tell the admin
> to install the app only for people they trust with this.
>
> There are no serverless functions, no third-party scripts and no calls outside
> the account. The one fetch in the browser reads the app's own JSON files.
