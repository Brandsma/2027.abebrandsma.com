import { h } from '/shared/ui.js';

// Shared by the phone and the TV: the golden figure on the "wanted" cards, and the city's clock.

const SHAPE = `<circle cx="30" cy="16" r="10.5"/><path d="M20 12a10.5 10.5 0 0 1 20 0z"/><circle cx="30" cy="3.8" r="3.4"/>
  <path d="M21.5 47h7.7v18H18v-4.5h3.5zM30.8 47h7.7v13.5H42V65H30.8z"/><path d="M22 28 9.5 15.5l4-4L25 23zM38 28l11 15-4.4 3.6L34 34z"/><path d="M23 27h14q3 0 3.4 4L42 49H18l1.6-18q.4-4 3.4-4z"/>`;

/** One of the three: an empty outline until found, then solid gold. */
export const figure = () => h('template', { html: `<svg class="ct-figure" viewBox="6 -2 48 70" aria-hidden="true"><g class="base">${SHAPE}</g><g class="shine"><circle cx="27" cy="12.5" r="4"/><path d="M25 30h3l-2 19h-4z"/></g></svg>` }).content.firstChild;

/** The three cards with a clue each; the clues appear one by one. */
export function wanted(d) {
  const cards = [0, 1, 2].map(() => {
    const clue = h('span.ct-clue');
    return { el: h('div.ct-card', figure(), clue), clue };
  });
  return {
    el: h('div.ct-wanted', cards.map((c) => c.el)),
    /** `clues` are known once the city is there; `found` has the numbers of the ones you have. */
    update(now, clues, found = []) {
      cards.forEach((c, i) => {
        const got = found.includes(i);
        const open = got || now >= d.startAt + (d.hints[i] ?? Infinity) * 1000;
        const text = clues && open ? clues[i] : now < d.startAt ? '' : '?';
        if (c.clue.textContent !== text) c.clue.textContent = text;
        c.el.classList.toggle('found', got);
        c.el.classList.toggle('open', open && !!clues);
      });
    },
  };
}

/** Seconds on the city's clock; never negative, so the countdown already shows people moving. */
export const cityTime = (now, startAt) => Math.max(0, (now - startAt) / 1000 + 10);
