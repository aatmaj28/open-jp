// "This looks wrong", at the foot of the cards of buildings and shops. It opens a report on GitHub with the place and the view filled in.
// Nobody is told anything by the button itself: the visitor reads the report there, adds what is wrong, and sends it or not.
import { h } from './dom';

const NEW = 'https://github.com/aatmaj28/open-jp/issues/new';
/** seen: the link to the view as it is now, and the time the map shows. */
export function wrong(seen: () => { link: string; time: string }) {
  const a = h('a', { class: 'wrong', target: '_blank', rel: 'noopener noreferrer', 'data-k': 'wrong', href: NEW }, 'This looks wrong');
  // The visitor may have moved since the card opened, so the report is filled in at the last moment.
  const fill = () => {
    const card = a.closest('#card'), sub = card?.querySelector<HTMLElement>('.sub'), name = card?.querySelector('h2')?.textContent ?? 'A building', { link, time } = seen();
    const body = [`**Place:** ${name}${sub ? ` (${sub.innerText.replace(/\s*\n\s*/g, ', ').trim()})` : ''}`, `**View:** ${link}`, `**Time on the map:** ${time}`, '', '**What looks wrong?**', '', '', '**How do you know?** A public link, or when you saw it yourself.', '', '', '<!-- Reports are public. Please leave out the names of people who live there, and photos that are not your own. -->'].join('\n');
    a.href = `${NEW}?${new URLSearchParams({ title: `Looks wrong: ${name}`, body })}`;
  };
  for (const e of ['pointerdown', 'focus', 'click']) a.addEventListener(e, fill);
  return h('p', { class: 'small tell' }, a, h('span', {}, 'Opens a public report on GitHub, filled in for you.'));
}
