// Timeline page: key dates and payments from the Option to Purchase to completion,
// for HDB resale, private and commercial/industrial property, with a downloadable PDF.
// HDB steps, fees and periods follow hdb.gov.sg (checked 9 Dec 2026). Private and commercial/industrial
// periods and fees are market practice written into each OTP, so they are inputs with usual defaults.
// Stamp duty uses the calculators' IRAS rules (window.SGDuty in site.js); due within 14 days of exercising.
(function(){
  var root = document.getElementById('timeline');
  if (!root) return;
  var DAY = 86400000;
  var TITLES = { switch: 'Sell and Buy Timeline', hdb: 'HDB Resale Timeline', private: 'Private Resale Timeline', launch: 'New Launch Timeline', commercial: 'Commercial and Industrial Timeline' };
  var BUYERS = { sc: 'Singapore citizen', pr: 'Permanent resident', fr: 'Foreigner' };
  var LOANS = { hdb: 'HDB housing loan', bank: 'Bank loan', none: 'No loan' };
  function $(id){ return document.getElementById(id); }
  function parseDate(v){ var p = (v || '').split('-'); return p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2]) : null; }
  function iso(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function addDays(d, n){ var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function weekdayOnOrBefore(d){ var x = new Date(d); while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() - 1); return x; }
  function addWorkDays(d, n){ var x = new Date(d); while (n > 0){ x.setDate(x.getDate() + 1); var w = x.getDay(); if (w > 0 && w < 6) n--; } return x; }
  function fmt(d){ return d.toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); }
  function monthYear(d){ return d.toLocaleDateString('en-SG', { month: 'short', year: 'numeric' }); }
  function short(d){ return d.toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^\d.]/g, '')); return isNaN(n) ? 0 : n; }
  function money(n){ return 'S$' + Math.round(n).toLocaleString('en-SG'); }
  function pct(n){ return (Math.round(n * 10) / 10) + '%'; }
  function esc(t){ return String(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clamp(n, lo, hi){ return Math.max(lo, Math.min(hi, n)); }
  function pay(amount, how){ return amount > 0 ? money(amount) + ' ' + how : ''; }

  // Read a form into plain values
  function read(kind){
    var f = $('tl-' + kind), v = { kind: kind, f: f };
    Array.prototype.forEach.call(f.elements, function(el){
      if (!el.name) return;
      v[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    });
    v.otp = parseDate(v.date) || new Date();
    v.price = num(v.price);
    v.loanType = v.loanType || 'bank';
    v.loan = v.loanType === 'none' ? 0 : Math.min(num(v.loan), v.price);
    v.cpfAvail = kind === 'commercial' ? 0 : num(v.cpf);
    v.legal = num(v.legal);
    v.count = +(v.count || 1);
    return v;
  }

  // Money: what is paid when, and how (cash or CPF OA)
  function funding(v){
    var res = v.kind !== 'commercial', m = {};
    if (v.kind === 'hdb'){
      m.optFee = clamp(num(v.optFee), 1, 1000);
      m.exFee = clamp(num(v.exFee), 0, 5000 - m.optFee);
      m.feeNote = num(v.optFee) > 1000 || num(v.optFee) + num(v.exFee) > 5000 ? 'HDB caps the option fee at S$1,000 and both fees together at S$5,000; the figures use the capped amounts.' : '';
    } else {
      m.optPct = clamp(num(v.fee), 0, 100); m.exPct = clamp(num(v.exPct), 0, 100 - m.optPct);
      m.optFee = Math.round(v.price * m.optPct / 100); m.exFee = Math.round(v.price * m.exPct / 100);
    }
    m.down = Math.max(0, v.price - v.loan);
    m.ltv = v.price ? v.loan / v.price * 100 : 0;
    // Minimum cash: 5% of the price with a bank loan on residential property (MAS); all cash for non-residential (no CPF)
    m.minCash = !res ? m.down : v.loanType === 'bank' ? v.price * 0.05 : 0;
    m.upfront = m.optFee + m.exFee;
    m.atCompletion = Math.max(0, v.price - v.loan - m.upfront);
    var cashNeeded = Math.min(m.atCompletion, Math.max(0, m.minCash - m.upfront));
    m.cpfUsed = res ? Math.min(v.cpfAvail, m.atCompletion - cashNeeded) : 0;
    m.completionCash = m.atCompletion - m.cpfUsed;
    m.bsd = window.SGDuty ? window.SGDuty.bsd(v.price, res ? 'res' : 'non') : 0;
    m.absdRate = res && window.SGDuty ? window.SGDuty.absdRate(v.buyer || 'sc', v.count) : 0;
    m.absd = Math.floor(v.price * m.absdRate);
    m.gst = v.kind === 'commercial' && v.gst ? Math.round(v.price * 0.09) : 0;
    m.totalCash = m.upfront + m.bsd + m.absd + v.legal + m.completionCash + m.gst;
    m.totalCpf = m.cpfUsed;
    m.total = m.totalCash + m.totalCpf;
    return m;
  }

  // Steps for each property type. A step: { date, approx, before, who, title, text, link, pay, key }
  function hdbSteps(v, m){
    var otp = v.otp, expiry = addDays(otp, 21), ex = addDays(otp, clamp(num(v.ex), 1, 21));
    var sub = addDays(ex, clamp(num(v.sub), 0, 60)), acc = addWorkDays(sub, 28), docs = addDays(acc, 21), done = addDays(acc, 56);
    var bank = v.loanType === 'bank';
    return [
      { before: true, who: 'Buyer', title: 'Get your HDB Flat Eligibility (HFE) letter',
        text: 'Apply on My Flat Dashboard. It shows whether you can buy, your CPF housing grants and HDB loan. You need a valid HFE letter before the seller can grant you an OTP.' },
      { before: true, who: 'Seller', title: 'Register an Intent to Sell', text: 'The seller must have registered it for more than 7 days before granting an OTP.' },
      { date: otp, who: 'Both', title: 'Seller grants the Option to Purchase (OTP)', h: 'Option to Purchase', hb: ['Expires in 21 calendar days, 4 pm'], pay: pay(m.optFee, 'cash'),
        text: 'Option fee of S$1 to S$1,000, paid to the seller. The OTP expires 21 calendar days later, on ' + fmt(expiry) + ' at 4 pm.' },
      { date: addWorkDays(otp, 1), who: 'Buyer', title: 'Submit a Request for Value', text: 'By the next working day, if you are using CPF savings or a housing loan.' },
      bank ? { date: addDays(ex, -1), approx: 'By', who: 'Buyer', title: 'Accept the bank’s Letter of Offer', text: 'Its date must be on or before the day you exercise the OTP.' } : null,
      { date: ex, who: 'Buyer', title: 'Exercise the OTP', h: 'Exercise the OTP', hb: [bank ? 'Bank Letter of Offer dated on or before this day' : 'Within the 21-day option period'], pay: pay(m.exFee, 'cash'),
        text: 'Pay the option exercise fee to the seller. The option fee and exercise fee together are at most S$5,000.' },
      { date: expiry, who: 'Both', title: 'OTP expires, 4 pm', h: 'OTP expires', hb: ['4 pm, 21 calendar days after the option date'], text: '21 calendar days after the option date, counting weekends and public holidays. If it is not exercised by then, the option fee is forfeited.' },
      { date: addDays(ex, 14), who: 'Buyer', title: 'Pay stamp duty', h: 'Stamp duty due', hb: ['Within 14 days of exercising'], pay: pay(m.bsd + m.absd, 'cash'),
        text: "Buyer's Stamp Duty " + money(m.bsd) + (m.absd ? ' and ABSD ' + money(m.absd) : '') + ', within 14 days of exercising the OTP.', link: ['calculators.html?price=' + Math.round(v.price) + '&type=res#stamp-duty', 'See the stamp duty working'] },
      { date: sub, who: 'Both', title: 'Submit the resale application', h: 'Resale application', hb: ['Buyer and seller, within 7 days of each other'], text: 'Each side submits its portion within the days agreed in the OTP, and within 7 days of each other.' },
      { date: acc, approx: 'By about', who: 'HDB', title: 'HDB accepts the resale application', h: 'HDB accepts', hb: ['Within 28 working days of a complete application'], text: 'Within 28 working days of a complete application with all documents (public holidays not counted here).' },
      { date: docs, approx: 'About', who: 'Both', title: 'Endorse the resale documents and pay fees', pay: pay(v.legal, 'cash'),
        text: 'Documents are ready about 3 weeks after acceptance. Legal and HDB fees as you entered them. HDB approves the resale once documents are endorsed and fees paid.' },
      { date: done, approx: 'About', who: 'Both', key: true, title: 'Completion: collect your keys', h: 'Completion', hb: ['About 8 weeks after HDB accepts', 'Collect your keys'],
        pay: [pay(m.completionCash, 'cash'), pay(m.cpfUsed, 'CPF')].filter(Boolean).join(' + '),
        text: 'About 8 weeks from HDB’s acceptance, the earliest possible date. The rest of the price is paid by your ' + (v.loan ? 'loan (' + money(v.loan) + '), ' : '') + 'CPF OA and cash.' }
    ].filter(Boolean);
  }

  function privateSteps(v, m, comm){
    var otp = v.otp, optDays = clamp(num(v.days), 1, 90), expiry = addDays(otp, optDays);
    var ex = addDays(otp, clamp(num(v.ex), 1, optDays)), weeks = clamp(num(v.weeks), 1, 52), done = addDays(ex, weeks * 7);
    var steps = [
      { before: true, who: 'Buyer', title: 'Get an In-Principle Approval for your loan',
        text: 'Know how much the bank will lend before you commit, so the Letter of Offer is ready before you exercise.', link: ['calculators.html#borrow', 'Check what you can borrow'] },
      comm ? { before: true, who: 'Buyer', title: 'Check approved use, GST and lease', text: 'Make sure your business fits the unit’s approved use, ask whether GST applies to the price, and check the remaining lease.' }
           : { before: true, who: 'Buyer', title: 'Check your ABSD and cash position', text: 'ABSD depends on your residency and how many homes you own. Stamp duty must be paid within 14 days of exercising.' },
      { date: otp, who: 'Both', title: 'Seller grants the Option to Purchase (OTP)', h: 'Option to Purchase', hb: ['Open ' + optDays + ' days', 'Apply for your bank loan'], pay: pay(m.optFee, 'cash'),
        text: 'Option fee of ' + pct(m.optPct) + ' of the price, paid to the seller. The option is open for ' + optDays + ' days (as written in your OTP), to ' + fmt(expiry) + '.' },
      v.loanType === 'bank' ? { date: addDays(ex, -1), approx: 'By', who: 'Buyer', title: 'Accept the bank’s Letter of Offer', text: 'Have your loan in place before you exercise the OTP.' } : null,
      { date: ex, who: 'Buyer', title: 'Exercise the OTP', h: 'Exercise the OTP', hb: ['Deposit now ' + pct(m.optPct + m.exPct) + ' of the price'], pay: pay(m.exFee, 'cash'),
        text: 'Exercise fee of ' + pct(m.exPct) + ', making a ' + pct(m.optPct + m.exPct) + ' deposit. Your lawyer holds it as stakeholder.' },
      { date: addDays(ex, 14), who: 'Buyer', title: 'Pay stamp duty', h: 'Stamp duty due', hb: ['Within 14 days of exercising'], pay: pay(m.bsd + m.absd, 'cash'),
        text: "Buyer's Stamp Duty " + money(m.bsd) + (m.absd ? ' and ABSD ' + money(m.absd) : comm ? ' (no ABSD on non-residential property)' : '') + ', within 14 days of exercising the OTP.',
        link: ['calculators.html?price=' + Math.round(v.price) + '&type=' + (comm ? 'non' : 'res') + '#stamp-duty', 'See the stamp duty working'] },
      { date: addDays(ex, 14), who: 'Seller', title: "Seller's Stamp Duty, if any",
        text: comm ? 'Industrial property sold within 3 years of buying. Commercial property (offices, shops) has none.' : 'If sold within the holding period (up to 4 years for homes bought on or after 4 July 2025).',
        link: ['calculators.html#sale-proceeds', 'Check Seller’s Stamp Duty'] }
    ];
    if (comm && v.jtc) steps.push({ date: addDays(ex, 7), approx: 'Soon after', who: 'Both', title: 'Apply for JTC’s approval', h: 'JTC approval', hb: ['Allow several weeks'],
      text: 'For JTC-leasehold land, JTC must approve the transfer of the lease and the buyer’s intended use. Allow several weeks.' });
    steps.push(
      { date: addDays(done, -21), approx: 'About', who: 'Both', title: 'Lawyers prepare for completion', pay: pay(v.legal, 'cash'),
        text: 'Title checks, loan' + (comm ? '' : ' and CPF') + ' documents, and the completion statement with the final amounts. Legal and other fees as you entered them.' },
// The cash part of the downpayment (and any GST) goes to your law firm 1 to 2 weeks before completion;
// on completion day the law firm pays the seller with it, your CPF OA and the bank loan.
(m.completionCash + m.gst) > 0 ? { date: weekdayOnOrBefore(addDays(done, -10)), approx: 'About', who: 'Buyer', title: 'Pay the rest of the downpayment to your law firm',
  pay: [pay(m.completionCash, 'cash'), m.gst ? pay(m.gst, 'GST') : ''].filter(Boolean).join(' + '),
  h: 'Balance to law firm', hb: ['1 to 2 weeks before completion'],
  text: 'About 1 to 2 weeks before completion, pay your cash for the rest of the downpayment' + (m.gst ? ', and the 9% GST,' : '') + ' to your law firm. It holds the money and pays the seller on completion day' + (comm ? '.' : '; your CPF OA is paid out by CPF Board on completion.') } : null,
{ date: done, who: 'Both', key: true, title: 'Completion: collect your keys', h: 'Completion', hb: [weeks + ' weeks after exercising', 'Law firm pays the seller'],
  pay: [pay(m.cpfUsed, 'CPF'), v.loan ? pay(v.loan, 'loan') : ''].filter(Boolean).join(' + '),
  text: weeks + ' weeks after exercising (as written in your OTP; usually 8 to 12 weeks' + (comm && v.jtc ? ', often longer while JTC’s approval is pending' : '') + '). Your law firm pays the seller the balance of the price: the cash you paid in' +
    (comm ? '' : ', your CPF OA') + (v.loan ? ' and the bank loan (' + money(v.loan) + ')' : '') + '. Then you collect the keys.' }
    );
    return steps.filter(Boolean);
  }

  // ---------- New launch (uncompleted private homes from a developer) ----------
  // Housing Developers Rules, normal progressive payment scheme: 5% booking fee at the OTP (cash), 15% within
  // 8 weeks of the OTP date, then stage payments, each due within 14 days of the developer's notice. The developer
  // sends the S&P to the buyer's lawyer within 2 weeks of the OTP; the buyer signs within 3 weeks of receiving it.
  // Seller's Stamp Duty: 4 years from the date the S&P is signed (homes bought on or after 4 July 2025).
  var STAGES = [
    ['booking', 'Booking fee', 5], ['eight', 'Balance of the 20% downpayment', 15],
    ['foundation', 'Foundation completed', 10], ['framework', 'Reinforced concrete framework', 10],
    ['walls', 'Partition walls', 5], ['ceiling', 'Roof and ceiling', 5],
    ['doors', 'Doors, windows, electrical wiring and plumbing', 5], ['carpark', 'Car park, roads and drains', 5],
    ['top', 'Temporary Occupation Permit (TOP)', 25], ['csc', 'Certificate of Statutory Completion (CSC)', 15]
  ];
  var STAGE_NAMES = { '': 'Not started', foundation: 'Foundation', framework: 'Framework', walls: 'Partition walls', ceiling: 'Roof and ceiling', doors: 'Doors, windows and wiring', carpark: 'Car park and roads' };
  function addMonths(d, n){ var x = new Date(d); x.setMonth(x.getMonth() + n); return x; }

  function launchFunding(v){
    var m = { launch: true };
    m.down = Math.max(0, v.price - v.loan);
    m.ltv = v.price ? v.loan / v.price * 100 : 0;
    var ownLeft = m.down, cpfLeft = v.cpfAvail, sum = 0;
    // Your own money (cash, then CPF OA) pays each instalment until the downpayment is used up; then the loan pays.
    // The 5% booking fee must be cash.
    m.stages = STAGES.map(function(s, i){
      var amt = i === STAGES.length - 1 ? Math.max(0, Math.round(v.price) - sum) : Math.round(v.price * s[2] / 100);
      sum += amt;
      var own = Math.min(ownLeft, amt), cash = 0, cpf = 0;
      ownLeft -= own;
      if (i === 0) cash = own; else { cpf = Math.min(cpfLeft, own); cpfLeft -= cpf; cash = own - cpf; }
      return { key: s[0], label: s[1], pct: s[2], amount: amt, cash: cash, cpf: cpf, loan: amt - own };
    });
    m.bsd = window.SGDuty ? window.SGDuty.bsd(v.price, 'res') : 0;
    m.absdRate = window.SGDuty ? window.SGDuty.absdRate(v.buyer || 'sc', v.count) : 0;
    m.absd = Math.floor(v.price * m.absdRate);
    m.stageCash = m.stages.reduce(function(a, s){ return a + s.cash; }, 0);
    m.totalCpf = m.stages.reduce(function(a, s){ return a + s.cpf; }, 0);
    m.loanDrawn = m.stages.reduce(function(a, s){ return a + s.loan; }, 0);
    m.totalCash = m.stageCash + m.bsd + m.absd + v.legal;
    m.total = m.totalCash + m.totalCpf;
    var first = m.stages.filter(function(s){ return s.loan > 0; })[0];
    m.firstLoan = first ? first.key : null;
    return m;
  }
  function splitText(s){ return [pay(s.cash, 'cash'), pay(s.cpf, 'CPF'), pay(s.loan, 'loan')].filter(Boolean).join(' + '); }

  function launchSteps(v, m){
    var otp = v.otp, spa = addDays(otp, 14), sign = addDays(otp, clamp(num(v.sign), 1, 35)), eight = addDays(otp, 56);
    var ssdEnd = addMonths(sign, 48);
    var tp = (v.top || '').split('-'), top = tp.length === 2 ? new Date(+tp[0], +tp[1] - 1, 15) : addMonths(otp, 36);
    if (top < addDays(eight, 30)) top = addDays(eight, 30);
    var csc = addMonths(top, 12);
    var order = ['foundation', 'framework', 'walls', 'ceiling', 'doors', 'carpark'];
    var reached = order.indexOf(v.stage) + 1;            // stages already completed when you buy
    var byKey = {}; m.stages.forEach(function(s){ byKey[s.key] = s; });
    var bank = v.loanType === 'bank';
    var steps = [
      { before: true, who: 'Buyer', title: 'Get an In-Principle Approval for your loan', text: 'So the bank’s Letter of Offer is ready before you sign the Sale and Purchase Agreement.', link: ['calculators.html#borrow', 'Check what you can borrow'] },
      { before: true, who: 'Buyer', title: 'Check your ABSD and cash', text: 'The 5% booking fee must be paid in cash. ABSD depends on your residency and how many homes you own.' },
      { date: otp, who: 'Buyer', title: 'Book the unit: Option to Purchase from the developer', pay: splitText(byKey.booking),
        h: 'Option to Purchase', hb: ['5% booking fee in cash', 'Appoint a lawyer and apply for your loan'],
        text: 'Pay the 5% booking fee in cash. Choose a lawyer and apply for your bank loan.' },
      { date: spa, approx: 'By', who: 'Developer', title: 'Developer sends the Sale and Purchase Agreement to your lawyer', text: 'Within 2 weeks of the OTP date.' },
      bank ? { date: addDays(sign, -1), approx: 'By', who: 'Buyer', title: 'Accept the bank’s Letter of Offer', text: 'Have your loan in place before you sign the S&P.' } : null,
      { date: sign, who: 'Buyer', title: 'Sign the Sale and Purchase Agreement (S&P)', h: 'Sign the S&P', hb: ['Within 3 weeks of your lawyer receiving it', '4-year SSD period starts'],
        text: 'Within 3 weeks of your lawyer receiving the S&P. Your 4-year Seller’s Stamp Duty period starts today: selling before ' + short(ssdEnd) + ' attracts SSD. Sign the mortgage documents at your lawyer’s.' },
      { date: addDays(sign, 14), who: 'Buyer', title: 'Pay stamp duty', pay: pay(m.bsd + m.absd, 'cash'),
        text: "Buyer's Stamp Duty " + money(m.bsd) + (m.absd ? ' and ABSD ' + money(m.absd) : '') + ', within 14 days of signing the S&P.', link: ['calculators.html?price=' + Math.round(v.price) + '&type=res#stamp-duty', 'See the stamp duty working'] }
    ];
    // 15% within 8 weeks of the OTP, plus any stages already completed (billed after you sign)
    var already = order.slice(0, reached).map(function(k){ return byKey[k]; });
    var eightPay = [byKey.eight].concat(already);
    var sumPay = function(list){ return list.reduce(function(a, s){ return { cash: a.cash + s.cash, cpf: a.cpf + s.cpf, loan: a.loan + s.loan }; }, { cash: 0, cpf: 0, loan: 0 }); };
    var ep = sumPay(eightPay), epPct = eightPay.reduce(function(a, s){ return a + s.pct; }, 0);
    steps.push({ date: eight, who: 'Buyer', title: 'Pay ' + epPct + '% of the price' + (already.length ? ' (15% plus stages already completed)' : ''), pay: splitText(ep),
      h: 'Balance of 20%', hb: ['Within 8 weeks of the OTP'].concat(already.length ? ['Includes ' + already.map(function(s){ return s.label.toLowerCase(); }).join(', ')] : []),
      text: '15% within 8 weeks of the OTP date, completing the 20% downpayment' + (already.length ? '. Stages already completed (' + already.map(function(s){ return s.pct + '% ' + s.label.toLowerCase(); }).join(', ') + ') are billed after you sign and are included here' : '') + '.' + (ep.loan ? ' Your loan starts paying from here.' : '') });
    // Remaining construction stages, spread evenly between the 8-week payment and TOP (estimates)
    var rest = order.slice(reached), k = rest.length;
    rest.forEach(function(key, j){
      var s = byKey[key], d = new Date(+eight + (top - eight) * (j + 1) / (k + 1));
      var firstLoan = m.firstLoan === key;
      steps.push({ date: d, approx: 'Estimated', month: true, who: 'Buyer', title: s.label + ': pay ' + s.pct + '%', pay: splitText(s),
        h: firstLoan ? 'Loan starts' : null, hb: firstLoan ? [s.label] : null,
        text: 'Due within 14 days of the developer’s notice. The date depends on construction progress.' + (firstLoan ? ' Bank loan disbursements start here, and monthly repayments begin on the amount drawn.' : '') });
    });
    steps.push(
      { date: top, approx: 'Expected', month: true, who: 'Both', key: true, title: 'TOP: collect your keys', pay: splitText(byKey.top),
        h: 'TOP: keys', hb: ['25% of the price'], text: '25% of the price is due when the Temporary Occupation Permit is issued. The date is the developer’s expected TOP; the actual date depends on construction.' },
      { date: csc, approx: 'About', month: true, who: 'Both', title: 'Certificate of Statutory Completion (CSC)', pay: splitText(byKey.csc),
        h: 'CSC', hb: ['Final 15%'], text: 'The final 15% of the price. CSC usually follows some months to a year or more after TOP.' },
      { date: ssdEnd, who: 'Buyer', title: 'Seller’s Stamp Duty period ends', h: 'SSD ends', hb: ['4 years from signing the S&P'],
        text: 'From this date you can sell without Seller’s Stamp Duty.', link: ['calculators.html#sale-proceeds', 'Check Seller’s Stamp Duty'] }
    );
    return steps.filter(Boolean);
  }
  function launchPurchaseRows(p){
    var v = p.v, rows = [['Purchase price', money(v.price)], ['Financing', LOANS[v.loanType] || 'Bank loan']];
    if (v.loanType !== 'none') rows.push(['Loan amount', money(v.loan)]);
    rows.push(['CPF OA available', money(v.cpfAvail)], ['Buyer', BUYERS[v.buyer] || BUYERS.sc], ['Homes owned after this purchase', String(v.count) + (v.count >= 3 ? ' or more' : '')],
      ['Option to Purchase date', short(v.otp)], ['Expected TOP', monthYear(p.done)], ['Construction already completed', STAGE_NAMES[v.stage || ''] || 'Not started']);
    return rows;
  }
  function launchFundingRows(p){
    var v = p.v, m = p.m, rows = [['Purchase price', money(v.price)]];
    if (v.loan) rows.push(['Loan (' + pct(m.ltv) + ' of price)', money(v.loan)]);
    var first = m.stages.filter(function(s){ return s.key === m.firstLoan; })[0];
    rows.push(['Downpayment (' + pct(100 - m.ltv) + ')', money(m.down), 'hi'],
      ['Booking fee, 5% (cash)', money(m.stages[0].cash)],
      ['Instalments paid in cash', money(m.stageCash - m.stages[0].cash)],
      ['Instalments paid by CPF OA', money(m.totalCpf)],
      ['Instalments paid by the loan', money(m.loanDrawn)]);
    if (first) rows.push(['Loan first drawn at', first.label]);
    return rows;
  }
  function launchSummaryRows(p){
    var m = p.m, keys = p.steps.filter(function(s){ return s.key; })[0], csc = p.steps.filter(function(s){ return s.h === 'CSC'; })[0], ssd = p.steps.filter(function(s){ return s.h === 'SSD ends'; })[0];
    var rows = [['Total cash', money(m.totalCash), 'hi'], ['Total CPF OA', money(m.totalCpf)], ['Loan drawn in stages', money(m.loanDrawn)], ['Total paid by you', money(m.total)],
      ["Buyer's Stamp Duty", money(m.bsd)], ['Additional Buyer\'s Stamp Duty' + (m.absdRate ? ' (' + Math.round(m.absdRate * 100) + '%)' : ''), money(m.absd)],
      ['Legal and other fees', money(p.v.legal)], ['Keys at TOP', monthYear(keys.date) + ' (expected)'], ['CSC', 'about ' + monthYear(csc.date)], ['Seller’s Stamp Duty period ends', short(ssd.date)],
      ['OTP to keys', gapText(p.days)]];
    return rows;
  }

  // ---------- Sell & Buy: selling your home and buying a private resale home, on one timeline ----------
  // IRAS (ABSD page, checked 16 Dec 2026): the home you sell is left out of your ABSD count if your buyer has exercised
  // their option before you exercise the option for your new home. Married couples (at least one SC) who pay ABSD on a
  // second home may get it refunded if they sell the first within 6 months, subject to IRAS conditions.
  // HDB (checked 16 Dec 2026): cash proceeds by the next working day after completion; CPF refund within 7 to 14 working
  // days; a temporary extension of stay of up to 3 months after completion if the buyer agrees, only if you have already
  // committed to buy a completed home (exercised its OTP) when you submit the resale application.
  function signed(v){ var s = String(v == null ? '' : v).trim(), n = num(s); return /^[−-]/.test(s) ? -n : n; }
  function switchPlan(){
    var v = read('switch'), sellHdb = v.sType !== 'private', S = {}, B = {}, warn = [];
    // Your sale
    S.hdb = sellHdb;
    S.otp = parseDate(v.sDate) || new Date();
    S.optDays = sellHdb ? 21 : clamp(num(v.sDays), 1, 90);
    S.expiry = addDays(S.otp, S.optDays);
    S.ex = addDays(S.otp, clamp(num(v.sEx), 1, S.optDays));
    if (sellHdb){ S.sub = addDays(S.ex, clamp(num(v.sSub), 0, 60)); S.acc = addWorkDays(S.sub, 28); S.done = addDays(S.acc, 56); }
    else { S.weeks = clamp(num(v.sWeeks), 1, 52); S.done = addDays(S.ex, S.weeks * 7); }
    S.cashIn = sellHdb ? addWorkDays(S.done, 1) : S.done;
    S.cpfIn = addWorkDays(S.done, 14);
    S.price = num(v.sPrice); S.loan = num(v.sLoan); S.cpf = num(v.sCpf); S.costs = num(v.sCosts);
    S.net = S.price - S.loan - S.cpf - S.costs;
    // Your purchase (private resale)
    B.otp = addDays(S.otp, Math.round(signed(v.pLead)));
    B.optDays = clamp(num(v.days), 1, 90);
    B.expiry = addDays(B.otp, B.optDays);
    B.linked = !!v.link;
    B.lag = clamp(Math.round(num(v.lag)), 0, 30);
    B.ex = B.linked ? new Date(Math.max(+addDays(S.ex, B.lag), +addDays(B.otp, 1))) : addDays(B.otp, clamp(num(v.ex), 1, B.optDays));
    B.late = +B.ex > +B.expiry;
    // Linked to the sale: complete a few working days after the CPF refund is in your OA (at least 8 weeks after you
    // exercise), and stay on in your current home until you get the new keys
    B.tied = !!v.tie;
    if (B.tied){
      var earliest = addDays(B.ex, 56), afterCpf = addWorkDays(S.cpfIn, 3);
      B.done = +afterCpf > +earliest ? afterCpf : addWorkDays(addDays(earliest, -1), 1);
      B.weeks = Math.round((B.done - B.ex) / DAY / 7);
    } else {
      B.weeks = clamp(num(v.weeks), 1, 52);
      B.done = addDays(B.ex, B.weeks * 7);
    }
    // The seller of your new home may stay on after completion
    B.sellerStay = clamp(num(v.pStay), 0, 3);
    B.keys = B.sellerStay ? addWorkDays(addDays(B.sellerStay < 1 ? addDays(B.done, 14) : addMonths(B.done, B.sellerStay), -1), 1) : B.done;
    B.sellerStayText = B.sellerStay < 1 ? '2 weeks' : B.sellerStay + (B.sellerStay === 1 ? ' month' : ' months');
    // When you move out of the home you sell
    var stayMonths = clamp(Math.round(num(v.sStay)), 0, 3);
    S.maxOut = addMonths(S.done, 3);
    S.out = B.tied ? new Date(Math.max(+S.done, +B.keys)) : stayMonths ? addMonths(S.done, stayMonths) : S.done;
    S.overStay = S.hdb && +S.out > +S.maxOut;
    if (S.overStay) S.out = S.maxOut;
    S.stayDays = Math.round((S.out - S.done) / DAY);
    S.stay = S.stayDays > 0;
    S.stayText = gapText(S.stayDays);
    // ABSD: the home you sell counts unless your buyer has exercised before you do
    B.soldCounted = !(+S.ex <= +B.ex);
    v.count = Math.min(3, 1 + Math.round(num(v.others)) + (B.soldCounted ? 1 : 0));
    // CPF refund from the sale can pay for the purchase only if it is in your OA before the purchase completes
    B.cpfRefundUsable = +S.cpfIn < +B.done;
    v.cpfAvail = num(v.cpf) + (B.cpfRefundUsable ? Math.max(0, S.cpf) : 0);
    v.otp = new Date(Math.min(+S.otp, +B.otp));
    var m = funding(v);
    B.balance = weekdayOnOrBefore(addDays(B.done, -10));
    B.prep = addDays(B.done, -21);
    // Cash out for the purchase, by date, against the sale money coming in
    var outs = [[B.otp, m.optFee], [B.ex, m.exFee], [addDays(B.ex, 14), m.bsd + m.absd], [B.prep, v.legal], [B.balance, m.completionCash]];
    m.beforeSale = outs.reduce(function(a, o){ return a + (+o[0] < +S.cashIn ? o[1] : 0); }, 0);
    m.fromSavings = m.totalCash - S.net;
    // Where you live between the two
    var gapOut = Math.round((B.keys - S.out) / DAY), overlap = Math.round((S.done - B.done) / DAY);
    // Warnings
    if (B.linked && B.late) warn.push('Your buyer exercises on ' + fmt(S.ex) + ', after your purchase option expires on ' + fmt(B.expiry) + '. Ask the seller for a longer option period, get your OTP later, or give your buyer fewer days to exercise.');
    if (!B.linked && B.soldCounted) warn.push('You exercise your purchase OTP before your buyer exercises theirs, so the home you are selling still counts for ABSD (' + Math.round(m.absdRate * 100) + '%, ' + money(m.absd) + '). Married couples with at least one Singapore citizen may get it refunded if they sell within 6 months of buying, subject to IRAS conditions.');
    if (S.hdb && S.stay && +B.ex > +S.sub) warn.push('HDB allows the extension of stay only if you have already exercised the OTP for your new home when you submit the resale application (' + fmt(S.sub) + '). Exercise your purchase OTP earlier, or submit the resale application later.');
    if (!B.cpfRefundUsable && S.cpf > 0) warn.push('Your CPF refund (' + money(S.cpf) + ') reaches your OA around ' + fmt(S.cpfIn) + ', after your purchase completes, so it is not counted towards the purchase. A later completion date for your new home, or ticking “Link purchase to selling timeline”, would let you use it.');
    if (S.overStay) warn.push('To stay until your new keys on ' + fmt(B.keys) + ' you would need more than the 3 months’ extension of stay HDB allows; it ends on ' + fmt(S.maxOut) + '. ' + (B.sellerStay ? 'Ask the seller of your new home for a shorter stay, or ' : '') + 'agree an earlier completion for your purchase.');
    if (gapOut > 0) warn.push('You move out of your current home on ' + fmt(S.out) + ' and get your new keys on ' + fmt(B.keys) + ': ' + gapText(gapOut) + ' to bridge' + (S.hdb && !S.stay ? '. HDB allows up to 3 months’ extension of stay if your buyer agrees.' : '.'));
    if (B.tied && S.stay && !S.hdb) warn.push('Staying on in the home you sell until ' + fmt(S.out) + ' (' + S.stayText + ' after completion) is a private arrangement: agree it with your buyer in the OTP.');
    if (overlap > 0) warn.push('Your purchase completes ' + gapText(overlap) + ' before your sale, so the cash for completion is needed before your sale proceeds arrive.');
    if (S.net < 0) warn.push('After repaying the loan, refunding CPF and paying the selling costs, the sale leaves a shortfall of ' + money(-S.net) + ' in cash.');
    m.warn = warn; m.sw = true;
    var steps = switchSteps(v, m, S, B);
    steps = steps.map(function(s, i){ return [s, i]; }).sort(function(a, b){
      var x = a[0].before ? -Infinity : +a[0].date, y = b[0].before ? -Infinity : +b[0].date;
      return x === y ? (a[0].last ? 1 : 0) - (b[0].last ? 1 : 0) || a[1] - b[1] : x - y;
    }).map(function(p){ return p[0]; });
    return { v: v, m: m, S: S, B: B, steps: steps, done: B.keys, days: Math.round((B.keys - v.otp) / DAY), gapOut: gapOut, overlap: overlap };
  }

  function switchSteps(v, m, S, B){
    var bank = v.loanType === 'bank', sale = 'Sale', buy = 'Purchase';
    var st = [];
    if (S.hdb) st.push({ before: true, who: sale, title: 'Register an Intent to Sell', text: 'On the HDB Flat Portal. It must have been registered for more than 7 days before you grant an OTP.' });
    st.push({ before: true, who: buy, title: 'Get an In-Principle Approval for your loan', text: 'Know how much the bank will lend before you commit, so the Letter of Offer is ready before you exercise.', link: ['calculators.html#borrow', 'Check what you can borrow'] },
      { date: S.otp, who: sale, title: 'Grant the Option to Purchase to your buyer', h: 'OTP to your buyer', hb: [S.hdb ? 'Expires in 21 days, 4 pm' : 'Open ' + S.optDays + ' days'],
        text: S.hdb ? 'Your buyer pays an option fee of S$1 to S$1,000. The OTP expires 21 calendar days later, on ' + fmt(S.expiry) + ' at 4 pm.' : 'Your buyer pays the option fee (usually 1% of the price). The option is open to ' + fmt(S.expiry) + '.' },
      { date: B.otp, who: buy, title: 'Get the Option to Purchase for your new home', h: 'Your OTP', hb: ['Open ' + B.optDays + ' days, to ' + short(B.expiry)], pay: pay(m.optFee, 'cash'),
        text: 'Option fee of ' + pct(m.optPct) + ' of the price, paid to the seller. The option is open for ' + B.optDays + ' days, to ' + fmt(B.expiry) + '.' },
      { date: S.ex, who: sale, title: 'Your buyer exercises the OTP', h: 'Buyer exercises', hb: ['Your home leaves your ABSD count'],
        text: (S.hdb ? 'Your buyer pays the exercise fee (option and exercise fee together up to S$5,000). ' : 'Your buyer pays the exercise fee, usually making a 5% deposit. ') +
          'Once this is done, the home you are selling no longer counts for ABSD on a purchase you exercise afterwards.' },
      bank ? { date: addDays(B.ex, -1), approx: 'By', who: buy, title: 'Accept the bank’s Letter of Offer', text: 'Have your loan in place before you exercise your OTP.' } : null,
      { date: B.ex, who: buy, title: 'Exercise the OTP for your new home', h: 'You exercise', hb: [B.linked ? (+B.ex === +S.ex ? 'Same day as your buyer' : gapText(Math.round((B.ex - S.ex) / DAY)) + ' after your buyer') : 'Deposit now ' + pct(m.optPct + m.exPct)], pay: pay(m.exFee, 'cash'),
        text: (B.linked ? (+B.ex === +S.ex ? 'The same day as your buyer, once your lawyer confirms that your buyer has exercised. ' : 'After your buyer has exercised, once your lawyer has confirmed it. ') + 'The home you are selling is then not counted for ABSD. ' : '') +
          'Exercise fee of ' + pct(m.exPct) + ', making a ' + pct(m.optPct + m.exPct) + ' deposit held by your lawyer.' },
      B.late ? { date: B.expiry, who: buy, title: 'Your purchase OTP expires', text: 'This is before the planned exercise date. Agree a longer option period with the seller, or the option fee is forfeited.' } : null,
      { date: addDays(B.ex, 14), who: buy, title: 'Pay stamp duty', h: 'Stamp duty due', hb: [m.absd ? 'Includes ABSD' : 'No ABSD'], pay: pay(m.bsd + m.absd, 'cash'),
        text: "Buyer's Stamp Duty " + money(m.bsd) + (m.absd ? ' and ABSD ' + money(m.absd) : '') + ', within 14 days of exercising. Homes counted for ABSD: ' + v.count + (B.soldCounted ? ' (the home you are selling is still counted)' : ' (not counting the home you are selling)') + '.',
        link: ['calculators.html?price=' + Math.round(v.price) + '&type=res#stamp-duty', 'See the stamp duty working'] });
    if (!S.hdb) st.push({ date: addDays(S.ex, 14), who: sale, title: "Seller's Stamp Duty, if any", text: 'If you bought your home within the holding period (up to 4 years for homes bought on or after 4 July 2025).', link: ['calculators.html#sale-proceeds', 'Check Seller’s Stamp Duty'] });
    if (S.hdb) st.push(
      { date: S.sub, who: sale, title: 'Submit the resale application', h: 'Resale application', hb: [S.stay ? 'State the extension of stay' : 'You and your buyer, within 7 days'],
        text: 'You and your buyer submit your portions within 7 days of each other.' + (S.stay ? ' State the extension of stay (' + S.stayText + ', to ' + fmt(S.out) + '); you must already have exercised the OTP for your new home.' : '') },
      { date: S.acc, approx: 'By about', who: 'HDB', title: 'HDB accepts the resale application', h: 'HDB accepts', hb: ['Within 28 working days'], text: 'Within 28 working days of a complete application with all documents.' });
    st.push(
      { date: S.done, approx: S.hdb ? 'About' : '', who: sale, title: 'Your sale completes', h: 'Sale completes', hb: [S.stay ? 'Stay on ' + S.stayText : 'Hand over the keys', 'Cash ' + (S.net > 0 ? money(S.net) : 'S$0') + ' to you'],
        text: 'Your loan is repaid and the CPF you used, with accrued interest (' + money(S.cpf) + '), is refunded to your CPF account. ' +
          (S.hdb ? 'HDB credits the cash proceeds, about ' + money(Math.max(0, S.net)) + ' after selling costs, to your bank account by the next working day.' : 'Your lawyer pays you the balance, about ' + money(Math.max(0, S.net)) + ' after selling costs.') +
          (S.stay ? ' You stay on for ' + S.stayText + ' as agreed with your buyer.' : ' Hand over the keys.') },
      { date: S.cpfIn, approx: 'By about', who: sale, title: 'CPF refund in your Ordinary Account', h: 'CPF refund', hb: [B.cpfRefundUsable ? 'In time for your purchase' : 'After your purchase completes'],
        text: (S.hdb ? 'HDB refunds your CPF within 7 to 14 working days of completion.' : 'Your lawyer arranges the CPF refund after completion; 14 working days is an estimate.') + (B.cpfRefundUsable ? ' It arrives before your purchase completes, so it can go towards it.' : ' It arrives after your purchase completes, so it is not counted towards it.') });
    if (S.stay) st.push({ date: S.out, last: true, who: sale, title: B.tied && +S.out === +B.keys ? 'Move out, the day you get your new keys' : 'Move out: the extension of stay ends', h: 'Move out', hb: [S.stayText + ' after completion'],
      text: (B.tied && +S.out === +B.keys ? 'You stay on until your new home is ready, so there is no gap to bridge. ' : '') + (S.hdb ? 'The extension ends automatically; HDB does not allow more than 3 months.' : 'As agreed with your buyer.') });
    st.push(
      { date: B.prep, approx: 'About', who: buy, title: 'Lawyers prepare for completion', pay: pay(v.legal, 'cash'), text: 'Title checks, loan and CPF documents, and the completion statement. Legal and other fees as you entered them.' },
      m.completionCash > 0 ? { date: B.balance, approx: 'About', who: buy, title: 'Pay the rest of the downpayment to your law firm', h: 'Balance to law firm', hb: ['1 to 2 weeks before completion'], pay: pay(m.completionCash, 'cash'),
        text: 'Your cash for the rest of the downpayment goes to your law firm, which pays the seller on completion day.' + (+B.balance >= +S.cashIn ? ' Your sale proceeds will have arrived by then.' : ' This is before your sale proceeds arrive.') } : null,
      { date: B.done, who: buy, key: !B.sellerStay, title: B.sellerStay ? 'Your purchase completes' : 'Your purchase completes: collect your keys', h: B.sellerStay ? 'Purchase completes' : 'New keys',
        hb: [B.weeks + ' weeks after you exercise'].concat(B.tied ? ['After your CPF refund'] : []), pay: [pay(m.cpfUsed, 'CPF'), v.loan ? pay(v.loan, 'loan') : ''].filter(Boolean).join(' + '),
        text: (B.tied ? 'Set a few working days after your CPF refund is in your OA, so it can go towards the purchase; agree this completion date with the seller in the OTP, and your lawyer will confirm the CPF timing. ' : '') +
          'Your law firm pays the seller the cash you paid in' + (m.cpfUsed ? ', your CPF OA (' + money(m.cpfUsed) + ')' : '') + (v.loan ? ' and the bank loan (' + money(v.loan) + ')' : '') + '.' + (B.sellerStay ? ' The seller stays on as agreed.' : ' Then you collect the keys.') },
      B.sellerStay ? { date: B.keys, who: buy, key: true, title: 'The seller moves out: collect your keys', h: 'New keys', hb: ['Seller stays ' + B.sellerStayText],
        text: 'The extension of stay you granted the seller ends. Agree it in the OTP: the date, the condition of the home on handover, and any deposit held until then.' } : null);
    return st.filter(Boolean).map(function(s){ s.lane = s.who === buy ? 'buy' : 'sell'; return s; });
  }

  function switchRows(p){
    var S = p.S, B = p.B, m = p.m, v = p.v;
    var sale = [['Selling', S.hdb ? 'HDB flat' : 'Private home'], ['Sale price', money(S.price)], ['Outstanding loan repaid', money(S.loan)], ['CPF refunded, with accrued interest', money(S.cpf)],
      ['Selling costs', money(S.costs)], [S.net >= 0 ? 'Cash proceeds to you' : 'Shortfall to pay', money(Math.abs(S.net)), 'hi'], ['Sale completes', short(S.done)]];
    if (S.stay) sale.push(['Move out (stay on ' + S.stayText + ')', short(S.out)]);
    var buy = [['Purchase price', money(v.price)]];
    if (v.loan) buy.push(['Loan (' + pct(m.ltv) + ' of price)', money(v.loan)]);
    buy.push(['Downpayment (' + pct(100 - m.ltv) + ')', money(m.down), 'hi'], ['Option fee and exercise fee (cash)', money(m.upfront)], ["Buyer's Stamp Duty", money(m.bsd)],
      ['ABSD' + (m.absdRate ? ' (' + Math.round(m.absdRate * 100) + '%)' : '') + (B.soldCounted ? ', home being sold still counted' : ''), money(m.absd)],
      ['Cash to your law firm before completion', money(m.completionCash)], ['CPF OA used' + (B.cpfRefundUsable && S.cpf ? ', including the refund' : ''), money(m.cpfUsed)], ['Legal and other fees', money(v.legal)], ['Purchase completes', short(B.done)]);
    if (B.sellerStay) buy.push(['Seller stays on', B.sellerStayText]);
    buy.push(['New keys', short(B.keys)]);
    var flow = [['Cash needed before your sale proceeds arrive', money(m.beforeSale), 'hi'], ['Total cash for the purchase', money(m.totalCash)], ['Cash from your sale', money(Math.max(0, S.net))],
      [m.fromSavings > 0 ? 'Cash still needed from savings' : 'Cash left over', money(Math.abs(m.fromSavings)), 'hi'],
      ['Between sale and purchase', p.gapOut > 0 ? gapText(p.gapOut) + ' to bridge after moving out' : p.overlap > 0 ? 'Purchase completes ' + gapText(p.overlap) + ' first' : (B.tied ? 'No gap: move out when you get your keys' : 'No gap: keys before you move out')]];
    return { sale: sale, buy: buy, flow: flow };
  }

  // At a glance for Sell & Buy: two lanes on shared date columns, so linked steps line up
  function lanes(p){
    var all = milestones(p), cols = [];
    all.forEach(function(s){ var k = iso(s.date); if (cols.indexOf(k) < 0) cols.push(k); });
    cols.sort();
    function laneMs(lane){
      var out = [];
      all.filter(function(s){ return s.lane === lane; }).forEach(function(s){
        var last = out[out.length - 1];
        if (last && iso(last.date) === iso(s.date)) last.h += ' · ' + s.h, last.hb = (last.hb || []).concat(s.hb || []), last.pay = [last.pay, s.pay].filter(Boolean).join(' + '), last.key = last.key || s.key;
        else out.push({ date: s.date, h: s.h, hb: (s.hb || []).slice(), pay: s.pay, key: s.key, approx: s.approx, col: cols.indexOf(iso(s.date)) });
      });
      return out;
    }
    return { n: cols.length, sell: laneMs('sell'), buy: laneMs('buy') };
  }
  // Sell & Buy at a glance on a true time scale: one scale for both lanes, so a 7-day gap is shorter than a 3-week
  // gap and a 1-day difference shows. Cards alternate above and below the line; when one would overlap a card on
  // that side it moves to the other side, or a row further out. Cards near the right end hang to the left of their dot.
  function placeCards(cards, cw, pad){
    var placed = [], prev = 'down';
    cards.forEach(function(c){
      var sides = prev === 'up' ? ['down', 'up'] : ['up', 'down'];
      for (var tier = 0; tier < 8; tier++){
        var hit = sides.filter(function(side){
          return !placed.some(function(o){ return o.side === side && o.tier === tier && c.l < o.l + cw + pad && o.l < c.l + cw + pad; });
        });
        if (hit.length){ c.side = hit[0]; c.tier = tier; break; }
      }
      prev = c.side; placed.push(c);
    });
    return cards;
  }
  function stackTiers(cards, gapIn, gapTier){
    var H = { up: [], down: [] };
    cards.forEach(function(c){ H[c.side][c.tier] = Math.max(H[c.side][c.tier] || 0, c.h); });
    function extent(a){ return a.length ? a.reduce(function(x, h){ return x + (h || 0); }, 0) + gapTier * (a.length - 1) + gapIn : 0; }
    var up = extent(H.up), axis = up;
    cards.forEach(function(c){
      var before = 0;
      for (var j = 0; j < c.tier; j++) before += (H[c.side][j] || 0) + gapTier;
      c.top = c.side === 'up' ? axis - gapIn - before - H.up[c.tier] + (H.up[c.tier] - c.h) : axis + gapIn + before;
    });
    return { axis: axis, height: up + extent(H.down) };
  }
  function drawLanes(p){
    var box = $('tl-switch-h');
    if (!box) return;
    var L = lanes(p), all = L.sell.concat(L.buy);
    box.innerHTML = '';
    if (!all.length || !box.clientWidth) return;
    var t0 = Math.min.apply(null, all.map(function(s){ return +s.date; })), t1 = Math.max.apply(null, all.map(function(s){ return +s.date; }));
    var CW = 158, PAD = 12, W = Math.max(box.clientWidth - 2, 760), span = Math.max(DAY, t1 - t0);
    function X(d){ return PAD + (d - t0) / span * (W - 2 * PAD); }
    [['sell', 'Your sale', L.sell], ['buy', 'Your purchase', L.buy]].forEach(function(l){
      if (!l[2].length) return;
      var title = document.createElement('p'); title.className = 'tlh-lane tlx-' + l[0]; title.textContent = l[1]; box.appendChild(title);
      var lane = document.createElement('div'); lane.className = 'tlx tlx-' + l[0]; lane.style.width = W + 'px'; box.appendChild(lane);
      var cards = l[2].map(function(s){
        var x = X(+s.date), right = x + CW + 2 > W, el = document.createElement('div'), notes = (s.pay ? [s.pay] : []).concat(s.hb || []);
        el.className = 'tlx-card' + (right ? ' tlx-r' : '') + (s.key ? ' tlh-key' : '');
        el.style.width = CW + 'px';
        el.innerHTML = '<p class="tlh-date">' + esc((s.approx && s.approx !== 'By' ? 'About ' : '') + short(s.date)) + '</p><h4>' + esc(s.h) + '</h4>' +
          (notes.length ? '<ul>' + notes.map(function(t, j){ return '<li' + (j === 0 && s.pay ? ' class="tlh-pay"' : '') + '>' + esc(t) + '</li>'; }).join('') + '</ul>' : '');
        lane.appendChild(el);
        return { s: s, x: x, l: right ? x - CW - 2 : x + 2, el: el, h: el.offsetHeight };
      });
      placeCards(cards, CW, 14);
      var g = stackTiers(cards, 18, 12), ax = g.axis + 4;
      lane.style.height = (g.height + 8) + 'px';
      var html = '<span class="tlx-axis" style="left:' + cards[0].x + 'px;width:' + (cards[cards.length - 1].x - cards[0].x) + 'px;top:' + ax + 'px"></span>';
      cards.forEach(function(c, i){
        var top = c.top + 4;
        c.el.style.left = c.l + 'px'; c.el.style.top = top + 'px';
        var a = c.side === 'up' ? top : ax, b = c.side === 'up' ? ax : top + c.h;
        html += '<span class="tlx-lead" style="left:' + (c.x - 1) + 'px;top:' + a + 'px;height:' + (b - a) + 'px"></span>' +
          '<span class="tlx-dot' + (c.s.key ? ' tlx-dot-key' : '') + '" style="left:' + c.x + 'px;top:' + ax + 'px"></span>';
        var n = cards[i + 1];
        if (n){
          var label = gapText(Math.round((n.s.date - c.s.date) / DAY)), w = n.x - c.x;
          if (w > label.length * 7 + 22) html += '<span class="tlx-gap" style="left:' + ((c.x + n.x) / 2) + 'px;top:' + ax + 'px">' + esc(label) + '</span>';
        }
      });
      lane.insertAdjacentHTML('afterbegin', html);
    });
  }
  function laneHtml(ms, n, title){
    if (!ms.length) return '';
    var html = '<p class="tlh-lane">' + esc(title) + '</p><div class="tlh" style="--n:' + n + '">';
    ms.forEach(function(s, i){
      var col = s.col + 1, up = i % 2 === 0, notes = (s.pay ? [s.pay] : []).concat(s.hb || []);
      html += '<div class="tlh-card ' + (up ? 'tlh-up' : 'tlh-down') + (s.key ? ' tlh-key' : '') + '" style="grid-column:' + col + ' / span 2">' +
        '<p class="tlh-date">' + esc((s.approx && s.approx !== 'By' ? 'About ' : '') + short(s.date)) + '</p><h4>' + esc(s.h) + '</h4>' +
        (notes.length ? '<ul>' + notes.map(function(t, j){ return '<li' + (j === 0 && s.pay ? ' class="tlh-pay"' : '') + '>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
      html += '<span class="tlh-dot' + (s.key ? ' tlh-dot-key' : '') + '" style="grid-column:' + col + '"></span>';
      if (i < ms.length - 1){
        var d = Math.round((ms[i + 1].date - s.date) / DAY);
        html += '<span class="tlh-gap" style="grid-column:' + col + ' / ' + (ms[i + 1].col + 1) + '">' + esc(gapText(d)) + '</span>';
      }
    });
    html += '<span class="tlh-line" style="grid-column:' + (ms[0].col + 1) + ' / ' + (ms[ms.length - 1].col + 1) + '"></span>';
    return html + '</div>';
  }

  function plan(kind){
    if (kind === "switch") return switchPlan();
    var v = read(kind), m = kind === 'launch' ? launchFunding(v) : funding(v);
    var steps = kind === 'hdb' ? hdbSteps(v, m) : kind === 'launch' ? launchSteps(v, m) : privateSteps(v, m, kind === 'commercial');
    // "Before the OTP" steps first, then by date (stable for same-day steps)
    steps = steps.map(function(s, i){ return [s, i]; }).sort(function(a, b){
      var x = a[0].before ? -Infinity : +a[0].date, y = b[0].before ? -Infinity : +b[0].date;
      return x === y ? a[1] - b[1] : x - y;
    }).map(function(p){ return p[0]; });
    var keys = steps.filter(function(s){ return s.key; })[0];
    return { v: v, m: m, steps: steps, done: keys.date, days: Math.round((keys.date - v.otp) / DAY) };
  }

  // Rows for the funding table and the PDF
  function purchaseRows(p){
    if (p.m.launch) return launchPurchaseRows(p);
    var v = p.v, rows = [['Purchase price', money(v.price)], ['Financing', LOANS[v.loanType] || 'Bank loan']];
    if (v.loanType !== 'none') rows.push(['Loan amount', money(v.loan)]);
    if (v.kind !== 'commercial') rows.push(['CPF OA available', money(v.cpfAvail)], ['Buyer', BUYERS[v.buyer] || BUYERS.sc], ['Homes owned after this purchase', String(v.count) + (v.count >= 3 ? ' or more' : '')]);
    if (v.kind === 'commercial') rows.push(['GST on the price', v.gst ? 'Yes, 9%' : 'No'], ['JTC-leasehold land', v.jtc ? 'Yes' : 'No']);
    rows.push(['Option to Purchase date', short(v.otp)]);
    return rows;
  }
  function fundingRows(p){
    if (p.m.launch) return launchFundingRows(p);
    var v = p.v, m = p.m, rows = [['Purchase price', money(v.price)]];
    if (v.loan) rows.push(['Loan (' + pct(m.ltv) + ' of price)', money(v.loan)]);
    rows.push(['Downpayment (' + pct(100 - m.ltv) + ')', money(m.down), 'hi'],
      ['Option fee and exercise fee (cash)', money(m.upfront)],
      [v.kind === 'hdb' ? 'Paid at completion: cash' : 'Paid to your law firm 1 to 2 weeks before completion: cash', money(m.completionCash)]);
    if (v.kind !== 'commercial') rows.push([v.kind === 'hdb' ? 'Paid at completion: CPF OA' : 'Paid on completion by CPF Board: CPF OA', money(m.cpfUsed)]);
    if (m.minCash && v.kind !== 'commercial') rows.push(['Minimum cash (5% with a bank loan)', money(m.minCash)]);
    return rows;
  }
  function summaryRows(p){
    if (p.m.launch) return launchSummaryRows(p);
    var m = p.m, rows = [['Total cash', money(m.totalCash), 'hi'], ['Total CPF OA', money(m.totalCpf)], ['Total payments', money(m.total)],
      ["Buyer's Stamp Duty", money(m.bsd)]];
    if (p.v.kind !== 'commercial') rows.push(['Additional Buyer\'s Stamp Duty' + (m.absdRate ? ' (' + Math.round(m.absdRate * 100) + '%)' : ''), money(m.absd)]);
    if (m.gst) rows.push(['GST at 9%', money(m.gst)]);
    rows.push(['Legal and other fees', money(p.v.legal)], ['Completion', short(p.done) + ' (estimated)'], ['Duration', p.days + ' days from the OTP']);
    return rows;
  }
  function table(rows){
    return '<table class="res tl-fund">' + rows.map(function(r){ return '<tr' + (r[2] ? ' class="total"' : '') + '><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>';
  }

// The milestones for the "At a glance" horizontal timeline, with the gaps between them
function milestones(p){
  return p.steps.filter(function(s){ return s.h && s.date; });
}
function gapText(days){
  if (days === 0) return 'same day';
  if (days < 14) return days + (days === 1 ? ' day' : ' days');
  if (days < 70) return Math.round(days / 7) + ' weeks';
  var mo = Math.round(days / 30.44);
  return mo < 24 ? mo + ' months' : (Math.round(mo / 6) / 2) + ' years';
}
function horizontal(p){
  var ms = milestones(p), n = ms.length;
  if (n < 2) return '';
  var html = '<div class="tlh" style="--n:' + n + '">';
  ms.forEach(function(s, i){
    var col = i + 1, up = i % 2 === 0, notes = (s.pay ? [s.pay] : []).concat(s.hb || []);
    html += '<div class="tlh-card ' + (up ? 'tlh-up' : 'tlh-down') + (s.key ? ' tlh-key' : '') + '" style="grid-column:' + col + ' / span 2">' +
      '<p class="tlh-date">' + esc((s.approx && s.approx !== 'By' ? 'About ' : '') + (s.month ? monthYear(s.date) : short(s.date))) + '</p>' +
      '<h4>' + esc(s.h) + '</h4>' +
      (notes.length ? '<ul>' + notes.map(function(t, j){ return '<li' + (j === 0 && s.pay ? ' class="tlh-pay"' : '') + '>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '</div>';
    html += '<span class="tlh-dot' + (s.key ? ' tlh-dot-key' : '') + '" style="grid-column:' + col + '"></span>';
    if (i < n - 1){
      var d = Math.round((ms[i + 1].date - s.date) / DAY);
      html += '<span class="tlh-gap" style="grid-column:' + col + '">' + esc(gapText(d)) + '</span>';
    }
  });
  html += '<span class="tlh-line" style="grid-column:1 / ' + n + '"></span>';
  html += '<p class="tlh-span" style="grid-column:1 / ' + n + '"><span>' + esc(gapText(p.days)) + ', OTP to keys</span></p>';
  return html + '</div>';
}

function render(kind){
    if (!$('tl-' + kind)) return;
    var p = plan(kind), m = p.m;
    if (m.sw){ renderSwitch(p); return; }
    $('tl-' + kind + '-sum').innerHTML = 'Keys in about <strong>' + (p.m.launch ? gapText(p.days) : Math.round(p.days / 7) + ' weeks') + '</strong> from the OTP: around <strong>' + esc(p.m.launch ? monthYear(p.done) : fmt(p.done)) + '</strong>' +
      (kind === 'hdb' ? '<span class="tl-exp">OTP expires ' + esc(fmt(addDays(p.v.otp, 21))) + ', 4 pm</span>' : '');
    $('tl-' + kind + '-fund').innerHTML =
      '<div><p class="eyebrow">Funding</p>' + table(fundingRows(p)) + '</div>' +
      '<div><p class="eyebrow">Summary</p>' + table(summaryRows(p)) + '</div>' +
      (m.feeNote ? '<p class="calc-note tl-warn">' + esc(m.feeNote) + '</p>' : '');
    $('tl-' + kind + '-list').innerHTML = p.steps.map(function(s){
      var when = s.before ? 'Before the OTP' : (s.approx ? s.approx + ' ' : '') + (s.month ? monthYear(s.date) : fmt(s.date));
      return '<li class="tl-step' + (s.before ? ' tl-before' : '') + (s.key ? ' tl-key' : '') + (s.pay ? ' tl-paid' : '') + '">' +
        '<p class="tl-when">' + esc(when) + '</p>' +
        '<div class="tl-body"><p class="tl-who tl-' + s.who.toLowerCase() + '">' + esc(s.who) + '</p>' +
        '<h3>' + esc(s.title) + '</h3>' +
        (s.pay ? '<p class="tl-money">' + esc(s.pay) + '</p>' : '') +
        '<p class="tl-text">' + esc(s.text) + '</p>' +
        (s.link ? '<p class="tl-link"><a href="' + esc(s.link[0]) + '">' + esc(s.link[1]) + ' →</a></p>' : '') +
        '</div></li>';
    }).join('');
    var hBox = $('tl-' + kind + '-h');
    if (hBox) hBox.innerHTML = horizontal(p);
    // Loan amount only matters with a loan
    var loanF = $('tl-' + kind).querySelector('[name="loan"]');
    var pctF = $('tl-' + kind).querySelector('[name="loanPct"]');
    if (loanF) loanF.closest('.f').hidden = p.v.loanType === 'none';
    if (pctF) pctF.closest('.f').hidden = p.v.loanType === 'none';
  }

  function stepsHtml(steps){
    return steps.map(function(s){
      var when = s.before ? 'Before the OTP' : (s.approx ? s.approx + ' ' : '') + (s.month ? monthYear(s.date) : fmt(s.date));
      return '<li class="tl-step' + (s.before ? ' tl-before' : '') + (s.key ? ' tl-key' : '') + (s.pay ? ' tl-paid' : '') + '">' +
        '<p class="tl-when">' + esc(when) + '</p>' +
        '<div class="tl-body"><p class="tl-who tl-' + s.who.toLowerCase() + '">' + esc(s.who) + '</p>' +
        '<h3>' + esc(s.title) + '</h3>' +
        (s.pay ? '<p class="tl-money">' + esc(s.pay) + '</p>' : '') +
        '<p class="tl-text">' + esc(s.text) + '</p>' +
        (s.link ? '<p class="tl-link"><a href="' + esc(s.link[0]) + '">' + esc(s.link[1]) + ' →</a></p>' : '') +
        '</div></li>';
    }).join('');
  }
  function renderSwitch(p){
    var S = p.S, B = p.B, m = p.m, f = $('tl-switch'), r = switchRows(p);
    $('tl-switch-sum').innerHTML = 'Sale completes around <strong>' + esc(fmt(S.done)) + '</strong>; new keys around <strong>' + esc(fmt(B.keys)) + '</strong>' +
      '<span class="tl-exp">' + esc(p.gapOut > 0 ? gapText(p.gapOut) + ' between moving out and new keys' : p.overlap > 0 ? 'Purchase completes ' + gapText(p.overlap) + ' before the sale' : (B.tied && S.stay ? 'You move out when you get your new keys' : 'New keys before you move out')) + '</span>';
    $('tl-switch-fund').innerHTML =
      (m.warn.length ? '<div class="tl-alerts">' + m.warn.map(function(w){ return '<p class="calc-note tl-warn">' + esc(w) + '</p>'; }).join('') + '</div>' : '') +
      '<div><p class="eyebrow">Your sale</p>' + table(r.sale) + '</div>' +
      '<div><p class="eyebrow">Your purchase</p>' + table(r.buy) + '</div>' +
      '<div><p class="eyebrow">Cash flow</p>' + table(r.flow) + '</div>';
    $('tl-switch-list').innerHTML = stepsHtml(p.steps);
    drawLanes(p);
    // Show only the fields that apply
    var hdb = S.hdb;
    [['sSub', hdb], ['sStay', !B.tied], ['sDays', !hdb], ['sWeeks', !hdb], ['ex', !B.linked], ['lag', B.linked], ['weeks', !B.tied], ['loan', p.v.loanType !== 'none'], ['loanPct', p.v.loanType !== 'none']].forEach(function(x){
      var el = f.querySelector('[name="' + x[0] + '"]'); if (el) el.closest('.f').hidden = !x[1];
    });
  }

  // ---------- PDF, in the layout of the calculators' reports ----------
  function buildPdf(kind){
    var P = window.EstherPDF, p = plan(kind), plain = P.plain;
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var X0 = 16, X1 = 194, BOTTOM = 280, y = 20;
    var OLIVE = [93, 88, 57], INK = [34, 34, 34], GREY = [90, 90, 90], RULE = [215, 210, 200], TINT = [241, 236, 226];
    function font(style, size, color, family){ doc.setFont(family || 'helvetica', style); doc.setFontSize(size); doc.setTextColor.apply(doc, color); }
    function footer(){
      font('normal', 7.5, GREY);
      doc.text(plain('Prepared ' + short(new Date()) + ' | www.esthertxe.com'), X0, 290);
      doc.text('Estimates only. Not legal, tax or financial advice.', X1, 290, { align: 'right' });
    }
    function room(h){ if (y + h > BOTTOM){ footer(); doc.addPage(); y = 20; } }
    function bar(title){
      room(16); y += 3;
      doc.setFillColor.apply(doc, OLIVE); doc.rect(X0, y, X1 - X0, 8.5, 'F');
      font('bold', 9.5, [248, 243, 237]); doc.text(title.toUpperCase(), X0 + 3.5, y + 5.7);
      y += 11;
    }
    function rows(list){
      list.forEach(function(r){
        font(r[2] ? 'bold' : 'normal', 9.5, INK);
        var label = doc.splitTextToSize(plain(r[0]), X1 - X0 - 70), h = Math.max(1, label.length) * 4.3 + 2.8;
        room(h);
        font(r[2] ? 'bold' : 'normal', 9.5, INK);
        if (r[2]){ doc.setFillColor.apply(doc, TINT); doc.rect(X0, y, X1 - X0, h, 'F'); }
        doc.setDrawColor.apply(doc, RULE); doc.setLineWidth(.2); doc.line(X0, y + h, X1, y + h);
        doc.text(label, X0 + 2.5, y + 4.6);
        font('bold', 9.5, INK); doc.text(plain(r[1]), X1 - 2.5, y + 4.6, { align: 'right' });
        y += h;
      });
    }
    // Header: title on the left, contact block on the right
    font('bold', 17, INK); doc.text(TITLES[kind], X0, 22);
    font('normal', 9, GREY); doc.text(p.m.sw ? 'Selling your home and buying the next, on one timeline' : 'From Option to Purchase to completion', X0, 28);
    P.contact.forEach(function(l, i){ font(i ? 'normal' : 'bold', 8.5, INK); doc.text(plain(l), X1, 14 + i * 4, { align: 'right' }); });
    doc.setDrawColor.apply(doc, OLIVE); doc.setLineWidth(.5); doc.line(X0, 39, X1, 39);
    y = 43;
    if (p.m.sw){
      var R = switchRows(p);
      bar('Your sale'); rows(R.sale);
      bar('Your purchase'); rows(R.buy);
      bar('Cash flow'); rows(R.flow);
      if (p.m.warn.length){
        y += 2;
        p.m.warn.forEach(function(w){
          font('normal', 8.5, INK);
          var ls = doc.splitTextToSize(plain('! ' + w), X1 - X0 - 6), h = ls.length * 3.9 + 3;
          room(h); font('normal', 8.5, INK);
          doc.setFillColor(250, 240, 226); doc.rect(X0, y, X1 - X0, h, 'F');
          doc.text(ls, X0 + 3, y + 4.4); y += h + 1.5;
        });
      }
    } else {
      bar(kind === 'hdb' ? 'HDB resale purchase' : kind === 'private' ? 'Private resale purchase' : kind === 'launch' ? 'New launch purchase' : 'Commercial / industrial purchase');
      rows(purchaseRows(p));
      bar('Funding'); rows(fundingRows(p));
    }
    bar('Timeline');
    p.steps.forEach(function(s, i){
      var when = s.before ? 'Before the OTP' : (s.approx ? s.approx + ' ' : '') + (s.month ? monthYear(s.date) : short(s.date));
      var right = when + (s.pay ? '  |  ' + s.pay : '');
      font('normal', 9.5, INK);
      var label = doc.splitTextToSize(plain((i + 1) + '. ' + s.title + (s.who ? ' (' + s.who + ')' : '')), X1 - X0 - 78), h = label.length * 4.3 + 2.8;
      room(h);
      font('normal', 9.5, INK);
      if (s.pay){ doc.setFillColor.apply(doc, TINT); doc.rect(X0, y, X1 - X0, h, 'F'); }
      doc.setDrawColor.apply(doc, RULE); doc.setLineWidth(.2); doc.line(X0, y + h, X1, y + h);
      doc.text(label, X0 + 2.5, y + 4.6);
      font(s.pay || s.key ? 'bold' : 'normal', 9.5, INK); doc.text(plain(right), X1 - 2.5, y + 4.6, { align: 'right' });
      y += h;
    });
    // At a glance: milestones on a dotted line, cards alternating above and below. cols: column of each milestone
    // (shared between the two lanes of Sell & Buy, so linked steps line up); n: number of columns.
    function glance(ms, cols, n, heading, laneTitle, spanText){
      if (ms.length < 2 && !laneTitle) return;
      var left = X0 + 3, right = X1 - 34, gap = (right - left) / Math.max(1, n - 1), cardW = Math.min(gap * 2 - 3, 46);
      var blocks = ms.map(function(s){
        var notes = (s.pay ? [s.pay] : []).concat(s.hb || []), lines = [];
        lines.push({ t: (s.approx && s.approx !== 'By' ? 'About ' : '') + (s.month ? monthYear(s.date) : short(s.date)), st: 'bold', sz: 6.8, c: GREY });
        font('bold', 8.2, INK); doc.splitTextToSize(plain(s.h), cardW).forEach(function(t){ lines.push({ t: t, st: 'bold', sz: 8.2, c: s.key ? OLIVE : INK }); });
        notes.forEach(function(nt, j){ font(j === 0 && s.pay ? 'bold' : 'normal', 6.8, INK); doc.splitTextToSize(plain(nt), cardW - 2).forEach(function(t, k){ lines.push({ t: (k ? '  ' : '- ') + t, st: j === 0 && s.pay ? 'bold' : 'normal', sz: 6.8, c: j === 0 && s.pay ? INK : GREY }); }); });
        return lines;
      });
      var hOf = function(lines){ return lines.reduce(function(a, l){ return a + (l.sz > 8 ? 3.6 : 3.1); }, 0); };
      var upH = 0, downH = 0;
      blocks.forEach(function(b, i){ if (i % 2 === 0) upH = Math.max(upH, hOf(b)); else downH = Math.max(downH, hOf(b)); });
      room(upH + downH + 26 + (heading ? 14 : 0) + (laneTitle ? 6 : 0));   // keep the heading with the diagram
      if (heading) bar(heading);
      if (laneTitle){ font('bold', 8.5, OLIVE); doc.text(plain(laneTitle.toUpperCase()), X0, y + 2); y += 5; }
      var lineY = y + upH + 6, xs = cols.map(function(c){ return left + gap * c; });
      doc.setDrawColor.apply(doc, OLIVE); doc.setLineWidth(.7); doc.setLineDashPattern([0.5, 1.2], 0);
      doc.line(xs[0], lineY, xs[xs.length - 1], lineY);
      ms.forEach(function(s, i){
        var x = xs[i], b = blocks[i], up = i % 2 === 0, bh = hOf(b);
        var ty = up ? lineY - 4 - bh + 2.6 : lineY + 6.5;
        doc.setDrawColor.apply(doc, OLIVE); doc.setLineWidth(.35); doc.setLineDashPattern([0.4, 0.8], 0);
        doc.line(x, up ? ty - 2.6 : lineY, x, up ? lineY : ty + bh - 2);
        doc.setLineDashPattern([], 0);
        b.forEach(function(l){ font(l.st, l.sz, l.c); doc.text(l.t, x + 1.8, ty); ty += l.sz > 8 ? 3.6 : 3.1; });
        if (i < ms.length - 1){
          var d = Math.round((ms[i + 1].date - s.date) / DAY), label = gapText(d), mid = (x + xs[i + 1]) / 2;
          font('bold', 6.5, OLIVE); var w = doc.getTextWidth(label) + 2.4;
          doc.setFillColor(255, 255, 255); doc.rect(mid - w / 2, lineY - 2, w, 4, 'F');
          doc.text(label, mid, lineY + 1, { align: 'center' });
        }
        doc.setFillColor.apply(doc, s.key ? OLIVE : [255, 255, 255]); doc.setDrawColor.apply(doc, OLIVE); doc.setLineWidth(.6);
        doc.circle(x, lineY, s.key ? 1.8 : 1.5, 'FD');
      });
      if (spanText){
        var spanY = lineY + downH + 9, a0 = xs[0], a1 = xs[xs.length - 1];
        doc.setDrawColor.apply(doc, GREY); doc.setLineWidth(.3); doc.setLineDashPattern([0.4, 0.9], 0);
        doc.line(a0, spanY, a1, spanY); doc.setLineDashPattern([], 0);
        font('normal', 7, GREY); var sw = doc.getTextWidth(spanText) + 3;
        doc.setFillColor(255, 255, 255); doc.rect((a0 + a1) / 2 - sw / 2, spanY - 2, sw, 4, 'F');
        doc.text(spanText, (a0 + a1) / 2, spanY + 1, { align: 'center' });
        y = spanY + 6;
      } else y = lineY + downH + 8;
    }
    if (p.m.sw){
      var L = lanes(p);
      // Same time scale for both lanes, as on the page; the purchase lane in blue-grey
      var allMs = L.sell.concat(L.buy), T0 = Math.min.apply(null, allMs.map(function(s){ return +s.date; })), T1 = Math.max.apply(null, allMs.map(function(s){ return +s.date; }));
      var CWm = 40, left0 = X0 + 2, right0 = X1 - 2, SPAN = Math.max(DAY, T1 - T0);
      // Lay out both lanes first, so the heading and both lanes start on one page together
      function layout(ms, colour){
        if (!ms.length) return null;
        var cards = ms.map(function(s){
          var x = left0 + (s.date - T0) / SPAN * (right0 - left0), right = x + CWm + 1 > right0, notes = (s.pay ? [s.pay] : []).concat(s.hb || []), lines = [];
          lines.push({ t: (s.approx && s.approx !== 'By' ? 'About ' : '') + short(s.date), st: 'bold', sz: 6.6, c: GREY });
          font('bold', 8, INK); doc.splitTextToSize(plain(s.h), CWm - 2).forEach(function(t){ lines.push({ t: t, st: 'bold', sz: 8, c: s.key ? colour : INK }); });
          notes.forEach(function(nt, j){ var b = j === 0 && s.pay; font(b ? 'bold' : 'normal', 6.6, INK); doc.splitTextToSize(plain(nt), CWm - 4).forEach(function(t, k){ lines.push({ t: (k ? '  ' : '- ') + t, st: b ? 'bold' : 'normal', sz: 6.6, c: b ? INK : GREY }); }); });
          var h = lines.reduce(function(a, l){ return a + (l.sz > 7.5 ? 3.5 : 3); }, 0);
          return { s: s, x: x, right: right, l: right ? x - CWm - 1 : x + 1, lines: lines, h: h };
        });
        placeCards(cards, CWm, 3);
        return { cards: cards, g: stackTiers(cards, 4.5, 3) };
      }
      function scaled(lay, title, colour){
        if (!lay) return;
        var cards = lay.cards, g = lay.g;
        font('bold', 8.5, colour); doc.text(plain(title.toUpperCase()), X0, y + 2); y += 5;
        var ax = y + g.axis + 1;
        doc.setDrawColor.apply(doc, colour); doc.setLineWidth(.7); doc.setLineDashPattern([0.5, 1.2], 0);
        doc.line(cards[0].x, ax, cards[cards.length - 1].x, ax);
        doc.setLineWidth(.35); doc.setLineDashPattern([0.4, 0.8], 0);
        cards.forEach(function(c){ var top = y + 1 + c.top; doc.line(c.x, c.side === 'up' ? top - 1 : ax, c.x, c.side === 'up' ? ax : top + c.h); });
        doc.setLineDashPattern([], 0);
        cards.forEach(function(c, i){
          var top = y + 1 + c.top, ty = top + 2.4, tx = c.right ? c.x - 1.8 : c.x + 1.8;
          doc.setFillColor(255, 255, 255); doc.rect(c.l + .6, top - 1, CWm - 1, c.h + .6, 'F');
          c.lines.forEach(function(l){ font(l.st, l.sz, l.c); doc.text(l.t, tx, ty, c.right ? { align: 'right' } : undefined); ty += l.sz > 7.5 ? 3.5 : 3; });
          var n = cards[i + 1];
          if (n){
            var label = gapText(Math.round((n.s.date - c.s.date) / DAY)); font('bold', 6.3, colour);
            var w = doc.getTextWidth(label) + 2.4;
            if (n.x - c.x > w + 5){ var mid = (c.x + n.x) / 2; doc.setFillColor(255, 255, 255); doc.rect(mid - w / 2, ax - 2, w, 4, 'F'); doc.text(label, mid, ax + 1, { align: 'center' }); }
          }
        });
        cards.forEach(function(c){ doc.setFillColor.apply(doc, c.s.key ? colour : [255, 255, 255]); doc.setDrawColor.apply(doc, colour); doc.setLineWidth(.6); doc.circle(c.x, ax, c.s.key ? 1.8 : 1.5, 'FD'); });
        y += g.height + 6;
      }
      var BLUE = [61, 96, 121], laySell = layout(L.sell, OLIVE), layBuy = layout(L.buy, BLUE);
      room([laySell, layBuy].reduce(function(a, l){ return a + (l ? l.g.height + 11 : 0); }, 0) + 16);
      bar('At a glance');
      scaled(laySell, 'Your sale', OLIVE);
      scaled(layBuy, 'Your purchase', BLUE);
    } else {
      var ms = milestones(p);
      glance(ms, ms.map(function(s, i){ return i; }), ms.length, 'At a glance', '', gapText(p.days) + ', OTP to keys');
      bar('Funding summary'); rows(summaryRows(p));
    }

    y += 4; room(24);
    font('normal', 8, GREY);
    var notes = [kind === 'switch' ? 'Your sale and your purchase on one timeline. Your current home is left out of your ABSD count if your buyer exercises their option before you exercise yours (IRAS). HDB credits cash proceeds by the next working day after completion and refunds CPF within 7 to 14 working days; an extension of stay of up to 3 months needs your buyer\'s agreement and an exercised OTP for your new home when you submit the resale application (HDB). ' + (plan(kind).B.tied ? 'Purchase completion is set a few working days after your CPF refund, and you stay on in the home you sell until you get your new keys; agree both dates in the OTPs. ' : '') + 'Private sale steps follow usual practice.' : kind === 'launch' ? 'Payment schedule per the Housing Developers Rules (normal progressive payment scheme): 5% booking fee, 15% within 8 weeks of the OTP, then construction stages, each due within 14 days of the developer\'s notice. Construction stage dates are estimates spread between the OTP and the expected TOP. Seller\'s Stamp Duty applies for 4 years from signing the S&P.'
               : kind === 'hdb' ? 'HDB steps, fees and periods from hdb.gov.sg. The OTP expires 21 calendar days after the option date, at 4 pm. HDB acceptance is within 28 working days of a complete application; completion is about 8 weeks after acceptance.'
                                : 'Option fee, option period and completion date are as agreed in your OTP; the figures use the values entered.',
                 'Stamp duty per IRAS rates. Minimum cash of 5% of the price applies with a bank loan on residential property. CPF OA cannot be used for commercial or industrial property. Legal and other fees are as entered.',
                 P.disclaimer];
    notes.forEach(function(n){ doc.splitTextToSize(plain(n), X1 - X0).forEach(function(l){ room(4); doc.text(l, X0, y); y += 3.7; }); y += 1.5; });
    footer();
    return doc;
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-tl-pdf]'), function(btn){
    var kind = btn.getAttribute('data-tl-pdf'), hint = $(btn.getAttribute('aria-describedby')), label = btn.textContent;
    btn.addEventListener('pointerenter', function(){ window.EstherPDF && window.EstherPDF.load().catch(function(){}); });
    btn.addEventListener('click', function(){
      if (!window.EstherPDF) return;
      btn.disabled = true; btn.textContent = 'Preparing PDF…';
      window.EstherPDF.load().then(function(){
        buildPdf(kind).save('Esther-Txe-' + TITLES[kind].toLowerCase().replace(/[^a-z]+/g, '-') + '-' + iso(kind === 'switch' ? plan(kind).S.otp : read(kind).otp) + '.pdf');
        if (hint) hint.textContent = 'Your PDF has been downloaded. If you cannot find it, check your Downloads folder.';
      }, function(){ if (hint) hint.textContent = 'The PDF could not be prepared. Please check your connection and try again.'; })
      .then(function(){ btn.disabled = false; btn.textContent = label; });
    });
  });

  // The time-scaled view needs the panel's width: draw it when the tab opens and when the window is resized
  (function(){
    var tab = $('tab-tl-switch'), timer;
    function redraw(){ var h = $('tl-switch-h'); if (h && h.clientWidth) drawLanes(plan('switch')); }
    if (tab) tab.addEventListener('click', function(){ setTimeout(redraw, 0); });
    window.addEventListener('resize', function(){ clearTimeout(timer); timer = setTimeout(redraw, 150); });
  })();

  ['hdb', 'private', 'launch', 'commercial', 'switch'].forEach(function(kind){
    var f = $('tl-' + kind);
    if (!f) return;
    var dateF = f.date || f.sDate;
    if (dateF && !dateF.value) dateF.value = iso(new Date());
    if (f.top && !f.top.value){ var t = new Date(); t.setMonth(t.getMonth() + 36); f.top.value = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2); }
// Loan % and loan amount stay in step: typing one fills in the other. When the price changes,
// whichever of the two was typed last is kept and the other is worked out again.
var lastLoan = 'pct';
function syncLoan(from){
  var price = num(f.price.value), pctF = f.loanPct, amtF = f.loan;
  if (!pctF || !amtF) return;
  if (from === 'pct'){ lastLoan = 'pct'; amtF.value = price ? Math.round(price * clamp(num(pctF.value), 0, 100) / 100).toLocaleString('en-SG') : ''; }
  else if (from === 'amt'){ lastLoan = 'amt'; var a = Math.min(num(amtF.value), price); pctF.value = price ? String(Math.round(a / price * 1000) / 10) : ''; }
  else syncLoan(lastLoan);
}
f.addEventListener('input', function(e){
  var n = e.target.name;
  if (n === 'loanPct') syncLoan('pct'); else if (n === 'loan') syncLoan('amt'); else if (n === 'price') syncLoan();
  render(kind);
});
    f.addEventListener('change', function(){ render(kind); });
    f.addEventListener('submit', function(e){ e.preventDefault(); render(kind); });
    // Tidy number fields on leaving them (1800000 -> 1,800,000)
    Array.prototype.forEach.call(f.querySelectorAll('input[data-money]'), function(el){
      el.addEventListener('blur', function(){ var n = num(el.value); if (n) el.value = Math.round(n).toLocaleString('en-SG'); });
    });
    render(kind);
  });
})();
