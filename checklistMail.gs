/**
 * B-Stage Bookkeeping — "Email me a copy" receiver for the Tax Season Checklist tool
 * (https://beestage.ca/tools/tax-season-checklist).
 *
 * Runs under the hello@beestage.ca Google account, so the email is sent FROM hello@beestage.ca.
 *
 * What it does for every valid request:
 *   1. saves the email address and what the visitor ticked in a Google Sheet "B-Stage Checklist Emails"
 *      (created automatically on first use, in the root of this account's Drive; internal use only);
 *   2. sends the visitor a copy of the checklist (HTML + plain text) with the B-Stage signature.
 *
 * Safety: the website sends only item ids + ticks. The wording of the email always comes from the
 * list below, so nobody can use this address to send their own text. Honeypot, per-address and
 * daily limits are applied.
 *
 * ONE-TIME SETUP (details are in the chat):
 *   1. Run authorize() once from the editor and accept the permissions.
 *   2. Run testSend() once: it sends a sample copy to hello@beestage.ca itself.
 *   3. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone. Copy the /exec URL.
 *   4. After any edit: Deploy > Manage deployments > edit > New version.
 */
const TOOL_URL = 'https://beestage.ca/tools/tax-season-checklist';
const LOGO_URL = 'https://beestage.ca/email-logo.png';
const SIG_LOGO_URL = 'https://beestage.ca/email-logo.png';
const SENDER_NAME = 'B-Stage Bookkeeping';
const REPLY_TO = 'hello@beestage.ca';
const SHEET_TITLE = 'B-Stage Checklist Emails';
const DAILY_LIMIT = 150;          // emails per day, whole site
const PER_ADDRESS_SECONDS = 600;  // the same address can get one copy per 10 minutes
const D = {
 "items": {
  "b1": "Every bank and credit card account is reconciled through the last day of the year",
  "b2": "No uncategorized or \"ask my accountant\" transactions left",
  "b3": "A receipt or invoice exists for each expense (or you know why not)",
  "b4": "Money owed to you and money you owe are up to date",
  "b5": "Personal and business spending are separated (owner draws or shareholder loans recorded correctly)",
  "b6": "GST/HST (and provincial sales tax, if you collect it) payable agrees with the returns you filed",
  "b7": "Payroll records match the payroll remittances and the year-end slips",
  "b8": "Equipment, vehicle and other larger purchases are listed with date and cost",
  "d1": "Year-end financial statements or reports from your books (profit and loss, balance sheet)",
  "d2": "Bank and credit card statements for the year",
  "d3": "Copies of GST/HST returns filed during the year",
  "d4": "Loan, lease and mortgage statements, with interest paid",
  "d5": "Last year's tax return and notice of assessment",
  "d6": "Any CRA letters or notices received",
  "s1": "Income and expense summary for the year",
  "s2": "Mileage or vehicle log, if you claim vehicle expenses",
  "s3": "Home-office details, if you claim them (area, bills)",
  "s4": "Instalment payments made to the CRA",
  "c1": "Shareholder loan account activity, dividends paid and owner pay",
  "c2": "Corporate documents and minutes for the year",
  "c3": "Instalments paid on the corporate tax",
  "e1": "Payroll summary and the year-end slips (T4 / T4A)"
 },
 "groups": [
  {
   "id": "base",
   "show": null,
   "title": "Bookkeeping ready",
   "items": [
    "b1",
    "b2",
    "b3",
    "b4",
    "b5",
    "b6",
    "b7",
    "b8"
   ]
  },
  {
   "id": "docs",
   "show": null,
   "title": "Documents for your tax preparer",
   "items": [
    "d1",
    "d2",
    "d3",
    "d4",
    "d5",
    "d6"
   ]
  },
  {
   "id": "sole",
   "show": "sole",
   "title": "Sole proprietor or self-employed",
   "items": [
    "s1",
    "s2",
    "s3",
    "s4"
   ]
  },
  {
   "id": "corp",
   "show": "corp",
   "title": "Corporation",
   "items": [
    "c1",
    "c2",
    "c3"
   ]
  },
  {
   "id": "emp",
   "show": "emp",
   "title": "Employees",
   "items": [
    "e1"
   ]
  }
 ],
 "dates": [
  [
   "T4 / T4A slips",
   "last day of February for the previous calendar year (next business day if that falls on a weekend)"
  ],
  [
   "Personal tax balance owing (including self-employed)",
   "April 30"
  ],
  [
   "Self-employed personal return filing",
   "June 15 (balance owing is still due April 30)"
  ],
  [
   "Instalments for business and professional income",
   "March 15, June 15, September 15, December 15"
  ],
  [
   "Corporate (T2) return filing",
   "within six months of the corporation's year-end"
  ],
  [
   "Corporate tax balance owing",
   "within two months of year-end, or three months for eligible CCPCs"
  ],
  [
   "GST/HST, monthly and quarterly filers",
   "file and pay one month after the end of the reporting period"
  ],
  [
   "GST/HST, annual filers",
   "usually three months after the fiscal year-end. Sole proprietors with a December 31 year-end and business income: pay by April 30, file by June 15"
  ]
 ],
 "datesNote": "If a due date falls on a Saturday, Sunday or a public holiday recognized by the CRA, it moves to the next business day. Dates and rules can change, so check the CRA's current pages.",
 "who": [
  [
   "Keep receipts and records",
   [
    1,
    0,
    0
   ]
  ],
  [
   "Record, categorize, reconcile",
   [
    0,
    1,
    0
   ]
  ],
  [
   "Reports from the books",
   [
    0,
    1,
    0
   ]
  ],
  [
   "Prepare and file returns",
   [
    0,
    0,
    1
   ]
  ],
  [
   "Decisions about deductions and tax planning",
   [
    0,
    0,
    1
   ]
  ]
 ],
 "whoCols": [
  "You",
  "Bookkeeper",
  "Tax preparer"
 ]
};

/** Signature shown at the bottom of the email. Edit the lines here if you want it changed. */
const SIGNATURE_LINES = [
  'Kind regards,',
  'B-Stage Bookkeeping Inc. Team',
  'hello@beestage.ca',
  '(204) 892-1309',
  'beestage.ca'
];

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function ok_() { return ContentService.createTextOutput(JSON.stringify({ result: 'ok' })).setMimeType(ContentService.MimeType.JSON); }
function fail_(why) { return ContentService.createTextOutput(JSON.stringify({ result: 'error', error: why })).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return ok_(); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '';
    if (!raw || raw.length > 20000) return fail_('bad request');
    const p = JSON.parse(raw);
    if (p.website) return ok_();                                   // honeypot: silently ignore bots
    const email = String(p.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return fail_('bad email');
    if (p.consent !== true) return fail_('no consent');

    const cache = CacheService.getScriptCache();
    const key = 'tsc_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email));
    if (cache.get(key)) return ok_();                              // same address, too soon
    const props = PropertiesService.getScriptProperties();
    const day = Utilities.formatDate(new Date(), 'America/Winnipeg', 'yyyy-MM-dd');
    let used = props.getProperty('day') === day ? Number(props.getProperty('count') || 0) : 0;
    if (used >= DAILY_LIMIT) { log_(email, p, 'DAILY LIMIT'); return fail_('limit'); }
    cache.put(key, '1', PER_ADDRESS_SECONDS);

    const state = normalize_(p);
    log_(email, p, 'saving');                                      // save first, so the address is kept even if sending fails
    const rowNo = lastRow_();
    try {
      sendCopy_(email, state);
      props.setProperties({ day: day, count: String(used + 1) });
      setStatus_(rowNo, 'sent');
    } catch (err) {
      setStatus_(rowNo, 'SEND ERROR: ' + err);
      return fail_('send');
    }
    return ok_();
  } catch (err) {
    return fail_(String(err));
  } finally {
    try { lock.releaseLock(); } catch (x) { }
  }
}

/** Keeps only known ids and boolean ticks. */
function normalize_(p) {
  const type = p.profile && p.profile.type === 'corp' ? 'corp' : 'sole';
  const emp = !!(p.profile && p.profile.employees === true);
  const ticks = {};
  (Array.isArray(p.items) ? p.items : []).slice(0, 60).forEach(function (it) {
    if (it && typeof it.id === 'string' && D.items[it.id] !== undefined) ticks[it.id] = it.done === true;
  });
  return { type: type, emp: emp, ticks: ticks };
}

function visibleGroups_(s) {
  return D.groups.filter(function (g) { return !g.show || (g.show === 'emp' ? s.emp : s.type === g.show); });
}

function profileLabel_(s) {
  return (s.type === 'corp' ? 'Corporation' : 'Sole proprietor') + (s.emp ? ', with employees' : '');
}

function build_(s) {
  const groups = visibleGroups_(s);
  let total = 0, done = 0;
  groups.forEach(function (g) { g.items.forEach(function (id) { total++; if (s.ticks[id]) done++; }); });
  const B = '#A76D45', BL = '#D59469', DK = '#7A4526';
  const openUrl = TOOL_URL + '?t=' + (s.type === 'corp' ? 'corp' : 'sole') + '&e=' + (s.emp ? '1' : '0') + '&d=' + Object.keys(s.ticks).filter(function (k) { return s.ticks[k] === true && /^[a-z][0-9]{1,2}$/.test(k); }).join(',') + '&utm_source=email&utm_medium=checklist_copy&utm_campaign=tax_checklist';
  let h = '';
  const BG = '#0b0b0c', CARD = '#121214', TX = '#f4efeb', SUB = '#c9bdb3', LINE = '#3a2a1f';
  const tdc = function (extra) { return 'bgcolor="' + CARD + '" style="background:' + CARD + ';background-image:linear-gradient(' + CARD + ',' + CARD + ');' + extra + '"'; };
  h += '<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><style>:root{color-scheme:dark;supported-color-schemes:dark;}body{background:#0b0b0c;}</style>';
  h += '<div style="margin:0;padding:0;background:' + BG + ';background-image:linear-gradient(' + BG + ',' + BG + ');color:' + TX + ';">';
  h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="' + BG + '" style="background:' + BG + ';background-image:linear-gradient(' + BG + ',' + BG + ');"><tr><td align="center" bgcolor="' + BG + '" style="background:' + BG + ';background-image:linear-gradient(' + BG + ',' + BG + ');padding:24px 10px;">';
  h += '<table role="presentation" width="720" cellpadding="0" cellspacing="0" bgcolor="' + CARD + '" style="width:100%;max-width:720px;background:' + CARD + ';background-image:linear-gradient(' + CARD + ',' + CARD + ');border:1px solid ' + LINE + ';font-family:Arial,Helvetica,sans-serif;color:' + TX + ';">';
  h += '<tr><td bgcolor="' + BG + '" style="background:' + BG + ';background-image:linear-gradient(' + BG + ',' + BG + ');padding:18px 28px;border-bottom:3px solid ' + B + ';"><a href="https://beestage.ca" style="text-decoration:none;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle"><img src="' + LOGO_URL + '" alt="B-Stage Bookkeeping" width="56" style="display:block;border:0;width:56px;height:auto;"></td><td valign="middle" style="padding-left:14px;font-family:Arial,Helvetica,sans-serif;"><span style="font-size:20px;font-weight:bold;letter-spacing:2px;color:' + B + ';">B-STAGE</span><br><span style="font-size:11px;letter-spacing:3px;color:' + BL + ';">BOOKKEEPING</span></td></tr></table></a></td></tr>';
  h += '<tr><td ' + tdc('padding:28px 28px 8px;') + '><h1 style="margin:0 0 8px;font-size:24px;line-height:1.3;color:#ffffff;">Your Tax Season Bookkeeping Checklist</h1>';
  h += '<p style="margin:0 0 4px;font-size:14px;color:' + SUB + ';">For: ' + esc_(profileLabel_(s)) + '</p>';
  h += '<p style="margin:0;font-size:15px;font-weight:bold;color:' + BL + ';">' + done + ' of ' + total + ' done</p></td></tr>';
  groups.forEach(function (g) {
    h += '<tr><td ' + tdc('padding:20px 28px 0;') + '><h2 style="margin:0 0 8px;font-size:16px;color:' + BL + ';border-bottom:1px solid ' + LINE + ';padding-bottom:6px;">' + esc_(g.title) + '</h2>';
    h += '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
    g.items.forEach(function (id) {
      const on = s.ticks[id] === true;
      const box = '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="18" height="18" align="center" valign="middle" ' + (on ? 'bgcolor="' + B + '"' : 'bgcolor="' + CARD + '"') + ' style="width:18px;height:18px;border:2px solid ' + B + ';background:' + (on ? B : CARD) + ';background-image:linear-gradient(' + (on ? B : CARD) + ',' + (on ? B : CARD) + ');color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;font-weight:bold;">' + (on ? '&#10003;' : '&nbsp;') + '</td></tr></table>';
      h += '<tr><td width="32" valign="top" style="padding:6px 0;">' + box + '</td>';
      h += '<td valign="top" style="padding:6px 0;font-size:14px;line-height:22px;color:' + (on ? SUB : TX) + ';' + (on ? 'text-decoration:line-through;' : '') + '">' + esc_(D.items[id]) + '</td></tr>';
    });
    h += '</table></td></tr>';
  });
  h += '<tr><td ' + tdc('padding:24px 28px 0;') + '><h2 style="margin:0 0 8px;font-size:16px;color:' + BL + ';border-bottom:1px solid ' + LINE + ';padding-bottom:6px;">Key dates</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
  D.dates.forEach(function (r) {
    h += '<tr><td valign="top" style="padding:7px 12px 7px 0;font-size:13px;line-height:19px;font-weight:bold;width:34%;border-bottom:1px solid ' + LINE + ';color:' + TX + ';">' + esc_(r[0]) + '</td><td valign="top" style="padding:7px 0;font-size:13px;line-height:19px;border-bottom:1px solid ' + LINE + ';color:' + TX + ';">' + esc_(r[1]) + '</td></tr>';
  });
  h += '</table><p style="margin:10px 0 0;font-size:12px;line-height:17px;color:' + SUB + ';">' + esc_(D.datesNote) + '</p></td></tr>';
  h += '<tr><td ' + tdc('padding:24px 28px 0;') + '><h2 style="margin:0 0 8px;font-size:16px;color:' + BL + ';border-bottom:1px solid ' + LINE + ';padding-bottom:6px;">Who does what</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
  h += '<tr><td style="padding:4px 0;font-size:11px;color:' + SUB + ';text-transform:uppercase;">Task</td>' + D.whoCols.map(function (c) { return '<td align="center" style="padding:4px 2px;font-size:10px;color:' + SUB + ';text-transform:uppercase;width:64px;">' + esc_(c) + '</td>'; }).join('') + '</tr>';
  D.who.forEach(function (r) {
    h += '<tr><td style="padding:7px 0;font-size:13px;color:' + TX + ';border-bottom:1px solid ' + LINE + ';">' + esc_(r[0]) + '</td>' + r[1].map(function (v) { return '<td align="center" style="padding:7px 4px;font-size:15px;font-weight:bold;border-bottom:1px solid ' + LINE + ';color:' + (v ? BL : '#5a4a3f') + ';">' + (v ? '&#10003;' : '&ndash;') + '</td>'; }).join('') + '</tr>';
  });
  h += '</table></td></tr>';
  h += '<tr><td align="center" ' + tdc('padding:30px 28px 8px;') + '><a href="' + esc_(openUrl) + '" style="display:inline-block;background:' + B + ';background-image:linear-gradient(' + B + ',' + B + ');color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:13px 24px;border-radius:6px;">Open the interactive checklist</a></td></tr>';
  h += '<tr><td ' + tdc('padding:22px 28px 6px;') + '><p style="margin:0 0 10px;font-size:14px;line-height:21px;color:' + TX + ';">B-Stage Bookkeeping works with small businesses across Canada: books that are reconciled, categorized and ready when your tax preparer asks for them.</p>';
  h += '<p style="margin:0;font-size:14px;line-height:21px;color:' + TX + ';">If you would like a hand getting there, just reply to this email.</p></td></tr>';
  h += '<tr><td ' + tdc('padding:18px 28px 28px;') + '><table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle" style="font-size:14px;line-height:22px;color:' + TX + ';padding-right:28px;">Kind regards,<br><b style="color:#ffffff;">B-Stage Bookkeeping Inc. Team</b><br><a href="mailto:hello@beestage.ca" style="color:' + BL + ';text-decoration:none;">hello@beestage.ca</a><br><a href="tel:+12048921309" style="color:' + BL + ';text-decoration:none;">(204) 892-1309</a><br><a href="https://beestage.ca" style="color:' + BL + ';text-decoration:none;">beestage.ca</a></td>';
  h += '<td valign="middle"><a href="https://beestage.ca"><img src="' + SIG_LOGO_URL + '" alt="B-Stage Bookkeeping" width="130" style="display:block;border:0;width:130px;height:auto;"></a></td></tr></table></td></tr>';
  h += '<tr><td bgcolor="' + BG + '" style="background:' + BG + ';background-image:linear-gradient(' + BG + ',' + BG + ');padding:14px 28px;font-size:11px;line-height:16px;color:' + SUB + ';border-top:1px solid ' + LINE + ';">You are receiving this because you asked for a copy of this checklist at beestage.ca. Your email address is used only by B-Stage Bookkeeping. Privacy Policy: <a href="https://beestage.ca/privacy-policy" style="color:' + BL + ';">beestage.ca/privacy-policy</a></td></tr>';
  h += '</table></td></tr></table></div>';

  // Gmail dark mode recolours text; fill the letters with a gradient of the same colour so it is left alone.
  h = h.replace(/style="([^"]*)"/g, function (m, st) {
    if (st.indexOf('background') >= 0) return m;
    const c = /(?:^|;)color:(#[0-9a-fA-F]{6})/.exec(st);
    if (!c) return m;
    return 'style="' + st + ';background-image:linear-gradient(' + c[1] + ',' + c[1] + ');-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;"';
  });

  let t = 'Your Tax Season Bookkeeping Checklist\nFor: ' + profileLabel_(s) + '\n' + done + ' of ' + total + ' done\n';
  groups.forEach(function (g) {
    t += '\n' + g.title.toUpperCase() + '\n';
    g.items.forEach(function (id) { t += (s.ticks[id] ? '[x] ' : '[ ] ') + D.items[id] + '\n'; });
  });
  t += '\nKEY DATES\n';
  D.dates.forEach(function (r) { t += '- ' + r[0] + ': ' + r[1] + '\n'; });
  t += D.datesNote + '\n\nWHO DOES WHAT (' + D.whoCols.join(' / ') + ')\n';
  D.who.forEach(function (r) { t += '- ' + r[0] + ': ' + r[1].map(function (v, i) { return v ? D.whoCols[i] : ''; }).filter(Boolean).join(', ') + '\n'; });
  t += '\nOpen the interactive checklist: ' + openUrl + '\n\n' + SIGNATURE_LINES.join('\n') + '\n\nYou are receiving this because you asked for a copy of this checklist at beestage.ca. Privacy Policy: https://beestage.ca/privacy-policy\n';
  return { html: h, text: t };
}

function sendCopy_(email, s) {
  const m = build_(s);
  GmailApp.sendEmail(email, 'Your Tax Season Bookkeeping Checklist', m.text, {
    htmlBody: m.html, name: SENDER_NAME, replyTo: REPLY_TO
  });
}

/* ---------- the sheet (created on first use) ---------- */
function sheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID');
  let ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(SHEET_TITLE);
    props.setProperty('SHEET_ID', ss.getId());
    const sh = ss.getSheets()[0];
    sh.setName('Emails');
    sh.appendRow(['Time (Winnipeg)', 'Email', 'Agreed to checklist copy', 'Profile', 'Done', 'Total', 'Page', 'Referrer', 'Status']);
    sh.getRange(1, 1, 1, 9).setFontWeight('bold').setBackground('#A76D45').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return ss.getSheets()[0];
}
function log_(email, p, status) {
  const s = normalize_(p);
  const vis = visibleGroups_(s);
  let total = 0, done = 0;
  vis.forEach(function (g) { g.items.forEach(function (id) { total++; if (s.ticks[id]) done++; }); });
  sheet_().appendRow([
    Utilities.formatDate(new Date(), 'America/Winnipeg', 'yyyy-MM-dd HH:mm:ss'), email, 'yes',
    profileLabel_(s), done, total,
    String(p.page || '').slice(0, 200), String(p.ref || '').slice(0, 200), status
  ]);
}
function lastRow_() { return sheet_().getLastRow(); }
function setStatus_(row, status) { sheet_().getRange(row, 9).setValue(status); }

/* ---------- run these once from the editor ---------- */
function authorize() {
  sheet_();
  GmailApp.getInboxUnreadCount();
  Logger.log('Authorized. Sheet: ' + SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')).getUrl());
}
function testSend() {
  const me = Session.getActiveUser().getEmail() || REPLY_TO;
  sendCopy_(me, { type: 'corp', emp: true, ticks: { b1: true, b2: true, d1: true, c1: true } });
  Logger.log('Sample sent to ' + me);
}
