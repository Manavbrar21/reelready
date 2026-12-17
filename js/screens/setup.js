import { h, toast } from '../lib/ui.js';
import { getProfile, saveProfile } from '../store.js';
import { show } from '../main.js';

const NICHES = ['Realtor', 'Mortgage Broker', 'Accountant', 'Dentist', 'Other'];

export async function render(root) {
  const p = (await getProfile()) || {};
  const name = h('input', { value: p.name || '', placeholder: 'e.g. Sam Gill', autocomplete: 'name' });
  const niche = h('select', {}, NICHES.map(n => h('option', { value: n }, n)));
  const known = NICHES.includes(p.niche);
  niche.value = p.niche ? (known ? p.niche : 'Other') : 'Realtor';
  const other = h('input', { value: known ? '' : (p.niche || ''), placeholder: 'What do you do? e.g. Insurance agent' });
  const otherWrap = h('div', {}, h('label', {}, 'Your business'), other);
  const city = h('input', { value: p.city || '', placeholder: 'e.g. Calgary' });
  const code = h('input', { value: p.accessCode || '', placeholder: 'From the studio', autocapitalize: 'off', autocomplete: 'off' });
  const syncOther = () => { otherWrap.hidden = niche.value !== 'Other'; };
  niche.onchange = syncOther; syncOther();

  root.append(
    h('h1', {}, p.name ? 'Settings' : 'Welcome 👋'),
    h('p', { class: 'sub' }, 'Tell us a little about you so your scripts sound like you.'),
    h('label', {}, 'Your name'), name,
    h('label', {}, 'What you do'), niche, otherWrap,
    h('label', {}, 'Your city'), city,
    h('label', {}, 'Access code'), code,
    h('button', { class: 'btn', onclick: async () => {
      const nicheVal = niche.value === 'Other' ? other.value.trim() : niche.value;
      if (!name.value.trim() || !nicheVal || !city.value.trim() || !code.value.trim())
        return toast('Please fill in every box');
      await saveProfile({ name: name.value.trim(), niche: nicheVal, city: city.value.trim(), accessCode: code.value.trim() });
      show('script');
    } }, p.name ? 'Save' : 'Get started'),
    p.name && h('button', { class: 'btn secondary', onclick: () => show('script') }, 'Cancel')
  );
}
