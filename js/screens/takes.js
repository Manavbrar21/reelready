import { h, toast, errorBox } from '../lib/ui.js';
import { getScript, listTakes, updateTake, deleteTake } from '../store.js';
import { transcribe } from '../api.js';
import { takeToWav } from '../lib/wav.js';
import { scoreTake, pickBest } from '../lib/takescore.js';
import { show } from '../main.js';

let urls = [];
export function leave() { urls.forEach(u => URL.revokeObjectURL(u)); urls = []; }

export async function render(root, { scriptId }) {
  const script = await getScript(scriptId);
  const scriptText = [script?.hook, script?.body].filter(Boolean).join(' ');
  const list = h('div');
  const status = h('div');
  const checkBtn = h('button', { class: 'btn', onclick: checkAll }, '✨ Check my takes');

  root.append(
    h('div', { class: 'topbar' }, h('h1', {}, 'Your takes'),
      h('button', { class: 'icon-btn', onclick: () => show('script') }, '✕')),
    h('p', { class: 'sub' }, script?.topic || ''),
    status, list, checkBtn,
    h('button', { class: 'btn secondary', onclick: () => show('record', { scriptId }) }, '🎥 Record more takes'));

  async function draw() {
    leave();
    const takes = await listTakes(scriptId);
    const best = pickBest(takes);
    list.innerHTML = '';
    if (!takes.length) list.append(h('p', { class: 'muted' }, 'No takes yet. Record one!'));
    checkBtn.hidden = !takes.some(t => typeof t.score !== 'number');
    takes.forEach((t, i) => {
      const url = URL.createObjectURL(t.blob); urls.push(url);
      const vid = h('video', { src: url + '#t=0.5', playsinline: true, preload: 'metadata', controls: true });
      list.append(h('div', { class: 'card take' }, vid,
        h('div', { style: 'flex:1' },
          h('strong', {}, `Take ${takes.length - i}`), ' ',
          t.id === best && h('span', { class: 'badge best' }, '★ Best'),
          h('div', { class: 'muted' }, `${Math.round(t.durationSec || 0)} sec`,
            typeof t.score === 'number' ? ` · score ${t.score}` : ' · not checked'),
          h('div', { class: 'row', style: 'margin-top:10px' },
            h('button', { class: 'btn small', onclick: () => show('edit', { takeId: t.id }) }, 'Use this take'),
            h('button', { class: 'btn small secondary', onclick: async () => {
              if (!confirm('Delete this take?')) return;
              await deleteTake(t.id); draw();
            } }, 'Delete')))));
    });
  }

  async function checkAll() {
    const todo = (await listTakes(scriptId)).filter(t => typeof t.score !== 'number');
    checkBtn.disabled = true;
    status.innerHTML = '';
    const bar = h('div'), label = h('p', { class: 'muted' });
    status.append(label, h('div', { class: 'progress' }, bar));
    const problems = [];
    for (let i = 0; i < todo.length; i++) {
      label.textContent = `Listening to take ${i + 1} of ${todo.length}…`;
      bar.style.width = `${(i / todo.length) * 100}%`;
      try {
        const words = await transcribe(await takeToWav(todo[i].blob));
        const { score } = scoreTake(scriptText, words);
        await updateTake(todo[i].id, { words, score });
      } catch (e) {
        problems.push(e.message || 'Could not check a take.');
        if (e.status !== undefined && e.status !== 413) break; // server/network problem: stop and let them retry
      }
    }
    status.innerHTML = '';
    if (problems.length) status.append(errorBox(problems[problems.length - 1], checkAll));
    else toast('Takes checked');
    checkBtn.disabled = false;
    draw();
  }

  await draw();
}
