'use strict';
const app = window.Telegram?.WebApp;
const endpoint = 'https://ldghhjpixkdnvthwxyqp.supabase.co/functions/v1/kinonavigator-web';
const get = id => document.getElementById(id);
const form = get('search');
const query = get('query');
const choices = get('choices');
const preview = get('preview');
const caption = get('caption');
const poster = get('poster');
const actions = get('actions');
const publish = get('publish');
const cancel = get('cancel');
let nonce = null;
let busy = false;
let allowPublish = false;
let alreadyPublished = false;

function status(message, error = false) {
  get('status').textContent = message;
  get('status').classList.toggle('error', error);
}
function setBusy(value) {
  busy = value;
  for (const button of form.querySelectorAll('button')) button.disabled = value;
  for (const button of choices.querySelectorAll('button')) button.disabled = value;
  publish.disabled = value || !allowPublish;
  cancel.disabled = value;
}
function clear() {
  nonce = null;
  alreadyPublished = false;
  publish.textContent = 'Опубликовать';
  choices.replaceChildren();
  choices.hidden = preview.hidden = actions.hidden = true;
  poster.hidden = true;
  poster.removeAttribute('src');
  caption.replaceChildren();
}
async function call(action, fields = {}) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-Telegram-Init-Data': app.initData},
    body: JSON.stringify({action,...fields}), signal: AbortSignal.timeout(20000), cache: 'no-store'
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Сервис временно недоступен.');
  return result;
}
function renderCaption(markup) {
  // Interpret only the text, bold title and quotation supported by our caption.
  const parsed = new DOMParser().parseFromString(markup, 'text/html');
  for (const node of parsed.body.childNodes) {
    if (node.nodeName === 'B' || node.nodeName === 'BLOCKQUOTE') {
      const element = document.createElement(node.nodeName.toLowerCase());
      element.textContent = node.textContent;
      caption.append(element);
    } else caption.append(document.createTextNode(node.textContent || ''));
  }
}
function render(result) {
  clear();
  if (result.kind === 'choices') {
    nonce = result.nonce;
    for (const movie of result.films) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice';
      button.textContent = movie.name;
      const details = document.createElement('small');
      details.textContent = [movie.year, movie.type].filter(Boolean).join(' · ');
      button.append(details);
      button.addEventListener('click', () => perform('choose', {id: movie.id, nonce}));
      choices.append(button);
    }
    choices.hidden = false;
    actions.hidden = false;
    publish.hidden = true;
    status('Выбери нужный вариант.');
  } else if (result.kind === 'preview') {
    nonce = result.nonce;
    renderCaption(result.card.caption);
    if (result.card.poster) {
      try {
        const url = new URL(result.card.poster);
        if (url.protocol === 'https:') { poster.src = url.href; poster.hidden = false; }
      } catch {}
    }
    preview.hidden = actions.hidden = publish.hidden = false;
    allowPublish = result.publicationEnabled === true;
    alreadyPublished = result.alreadyPublished === true;
    if (alreadyPublished) publish.textContent = 'Опубликовать повторно';
    status(!allowPublish ? 'Предпросмотр. Публикация пока отключена.' :
      alreadyPublished ? 'Фильм уже публиковался. Повторяй отправку, только если прежнее сообщение удалено.' :
      'Проверь карточку перед отправкой.');
  } else if (result.kind === 'published') {
    status('Карточка опубликована в теме «Кино» ✓');
  } else if (result.kind === 'empty') {
    status('Фильм не найден. Попробуй другое название или год.');
  } else if (result.kind === 'cancelled') {
    status('Отменено. Можно начать новый поиск.');
  }
}
poster.addEventListener('error', () => {poster.hidden = true;});
async function perform(action, fields = {}) {
  if (busy) return;
  setBusy(true);
  if (action === 'search') clear();
  status(action === 'publish' ? 'Публикуем карточку…' : 'Загружаем…');
  try { render(await call(action, fields)); }
  catch (error) {
    status(action === 'publish' && (error instanceof TypeError || error.name === 'TimeoutError')
      ? 'Ответ не получен. Проверь тему «Кино» перед повторной отправкой.' : (error.message || 'Не удалось получить ответ.'), true);
    if (action === 'publish') allowPublish = false;
  } finally { setBusy(false); }
}
form.addEventListener('submit', event => {event.preventDefault();perform('search',{query:query.value.trim()});});
publish.addEventListener('click', () => {if(nonce&&allowPublish)perform('publish',{nonce,replaceDeleted:alreadyPublished});});
cancel.addEventListener('click', () => {if(nonce)perform('cancel',{nonce});});
async function init() {
  if (!app?.initData) {
    status('Открой Кинонавигатор кнопкой в личном чате бота «Водная обитель».');
    return;
  }
  app.ready(); app.expand();
  try {
    await call('hello');
    form.hidden = false;
    status('Введи название фильма или сериала.');
  } catch (error) {status(error.message || 'Доступ проверить не удалось.', true);}
}
void init();
