const $ = (selector) => document.querySelector(selector);

async function api(path, body = {}) {
  const response = await fetch(`/api/${path}`, { method: 'POST', body: JSON.stringify(body) });
  const json = await response.json();
  show(json);
  if (!response.ok) throw new Error(json.message);
  return json;
}

const make = (tag, text, className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
