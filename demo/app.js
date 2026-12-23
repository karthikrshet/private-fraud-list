const $ = (selector) => document.querySelector(selector);

async function api(path, body = {}) {
  const response = await fetch(`/api/${path}`, { method: 'POST', body: JSON.stringify(body) });
  const json = await response.json();
  show(json);
  if (!response.ok) throw new Error(json.message);
  return json;
}

const make = (tag, text, className = '') => Object.assign(document.createElement(tag), { textContent: text, className });

function show({ holders, operator, misbehaving }) {
  $('#holders').replaceChildren(...holders.map(({ value, mode }, index) => {
    const header = make('header', '');
    const select = make('select', '');
    select.setAttribute('aria-label', `Key holder ${index + 1} is`);
    for (const option of ['working', 'offline', 'lying']) select.append(new Option(option, option, false, option === mode));
    select.addEventListener('change', () => api('mode', { holder: index, mode: select.value }));
    header.append(make('span', `Key holder ${index + 1}${misbehaving.includes(index + 1) ? ', caught lying' : ''}`), select);
    const item = make('li', '');
    item.append(header, make('code', value || (mode === 'offline' ? 'nothing, it is offline' : 'nothing yet')));
    return item;
  }));
  $('#operator').replaceChildren(...operator.map(({ tag, member }) => {
    const item = make('li', '');
    item.append(make('code', tag), make('span', `from ${member}`));
    return item;
  }));
}

const REASONS = { money_mule: 'money mule', purchase_scam: 'purchase scam' };

function describe({ listed, confirmed, reports }) {
  const title = confirmed ? 'Reported by two companies' : listed ? 'Reported by one company' : 'Not on the list';
  const advice = confirmed ? 'Hold the payment and review it.' : listed ? 'Not confirmed yet. Take a closer look.' : 'Nothing known about this account.';
  const lines = reports.map(({ member, reason, month }) => make('p', `${member}: ${REASONS[reason] ?? reason}, ${month}`));
  $('#result').replaceChildren(make('strong', title, listed ? 'warn' : ''), make('p', advice), ...lines);
}

async function run(button, action) {
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    $('#result').replaceChildren(make('strong', 'No answer', 'warn'), make('p', error.message));
  }
  button.disabled = false;
}

const text = () => $('#text').value;
const check = () => run($('#check'), async () => describe(await api('check', { text: text() })));

$('#form').addEventListener('submit', (event) => {
  event.preventDefault();
  check();
});
$('#report').addEventListener('click', () => run($('#report'), async () => {
  await api('report', { text: text() });
  $('#result').replaceChildren(make('strong', 'Report sent'), make('p', 'The operator stored a tag and a locked box. It does not know which account this is.'));
}));
$('#guess').addEventListener('click', () => run($('#guess'), async () => {
  const { tried } = await api('guess');
  $('#result').replaceChildren(make('strong', `Stopped after ${tried} guesses`), make('p', 'The key holders limit every member. The list alone cannot be used to test guesses.'));
}));
for (const button of document.querySelectorAll('[data-text]')) {
  button.addEventListener('click', () => {
    $('#text').value = button.dataset.text;
    check();
  });
}
api('views');
