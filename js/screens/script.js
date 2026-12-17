import { h, toast, errorBox, uid } from '../lib/ui.js';
import { getProfile, saveScript, listScripts } from '../store.js';
import { suggestTopics, generateScript } from '../api.js';
import { spokenSeconds } from '../lib/teleprompter.js';
import { show } from '../main.js';

export async function render(root) {
  const profile = await getProfile();
  const topic = h('input', { placeholder: 'What do you want to talk about?' });
  const ideas = h('div', { class: 'chips' });
  const status = h('div');
  const result = h('div');

  root.append(
    h('div', { class: 'topbar' }, h('h1', {}, 'New reel'),
      h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => show('setup') }, '⚙︎')),
    h('p', { class: 'sub' }, `Hi ${profile.name.split(' ')[0]} — let's write your script.`),
    topic,
    h('div', { class: 'row', style: 'margin-top:10px' },
      h('button', { class: 'btn secondary', style: 'margin:0', onclick: getIdeas }, '💡 Give me ideas'),
      h('button', { class: 'btn', style: 'margin:0', onclick: write }, 'Write my script')),
    ideas, status, result
  );

  const busy = on => { status.innerHTML = ''; if (on) status.append(h('div', { class: 'spinner' })); };

  async function getIdeas() {
    busy(true); ideas.innerHTML = '';
    try {
      const topics = await suggestTopics(profile);
      busy(false);
      ideas.style.marginTop = '12px';
      topics.forEach(t => ideas.append(h('button', { class: 'chip', onclick: () => { topic.value = t; write(); } }, t)));
    } catch (e) { busy(false); status.append(errorBox(e.message, getIdeas)); }
  }

  async function write() {
    if (!topic.value.trim()) return toast('Type a topic or tap "Give me ideas"');
    busy(true); result.innerHTML = '';
    try {
      const s = await generateScript({ niche: profile.niche, city: profile.city, topic: topic.value.trim() });
      busy(false);
      showScript({ id: uid(), topic: topic.value.trim(), hooks: s.hooks.slice(0, 3), hook: s.hooks[0], body: s.body, createdAt: Date.now() });
    } catch (e) { busy(false); status.append(errorBox(e.message, write)); }
  }

  function showScript(script) {
    result.innerHTML = '';
    const hookCards = script.hooks.map((hk, i) => {
      const card = h('div', { class: 'card pick' + (i === 0 ? ' selected' : '') }, hk);
      card.onclick = () => { script.hook = hk; hookCards.forEach(c => c.classList.toggle('selected', c === card)); updateLen(); };
      return card;
    });
    const body = h('textarea', {}, script.body);
    const len = h('p', { class: 'muted' });
    const updateLen = () => {
      const secs = spokenSeconds(script.hook + ' ' + body.value);
      len.textContent = `≈ ${secs} seconds`;
      len.className = secs < 30 || secs > 45 ? 'warn' : 'ok';
      if (secs < 30) len.textContent += ' — a bit short'; else if (secs > 45) len.textContent += ' — a bit long';
    };
    body.oninput = updateLen; updateLen();
    result.append(
      h('h2', {}, 'Pick your opening line'), ...hookCards,
      h('h2', {}, 'Your script'), h('p', { class: 'muted' }, 'Change any words so it sounds like you.'), body, len,
      h('button', { class: 'btn', onclick: async () => {
        script.body = body.value.trim();
        await saveScript(script);
        show('record', { scriptId: script.id });
      } }, '🎥 Start recording'));
    result.scrollIntoView({ behavior: 'smooth' });
  }

  const past = await listScripts();
  if (past.length) {
    root.append(h('h2', {}, 'Your scripts'), ...past.slice(0, 10).map(s =>
      h('div', { class: 'card pick', onclick: () => show('takes', { scriptId: s.id }) },
        h('strong', {}, s.topic), h('div', { class: 'muted' }, new Date(s.createdAt).toLocaleDateString()))));
  }
  root.append(h('button', { class: 'btn secondary', onclick: () => show('record', {}) }, 'I have my own script'));
}
