import { window01 } from '../timeline.js';

const CAPTIONS = [
  { a: 5.8, b: 9.6, n: 'I', name: 'The Stellar Core', line: 'A photon is scattered every centimetre.' },
  { a: 19.2, b: 24.0, n: 'II', name: 'The Emission Nebula', line: 'Free at last, through ionised gas and dust.' },
  { a: 36.4, b: 40.6, n: 'III', name: 'The Gravitational Lens', line: 'Mass bends the road. The nebula becomes a ring.' },
  { a: 54.4, b: 58.8, n: 'IV', name: 'The Comet’s Tails', line: 'Sunlight pushes dust one way, the solar wind another.' },
  { a: 71.4, b: 75.6, n: 'V', name: 'Earth’s Atmosphere', line: 'Air scatters the blue out of a sunbeam first.' },
  { a: 88.8, b: 92.2, n: 'VI', name: 'The Prism & the Notebook', line: 'Glass sorts what is left.' },
];

const show = (node, amount) => {
  node.style.opacity = amount;
  node.style.setProperty('--shade', amount * amount);
};

export class Titles {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="opening"><p class="big">Cartography of Light</p></div>
      <div class="caption"><p class="name"></p><p class="line"></p></div>
      <div class="closing"><p class="big">Cartography of Light</p><p class="line">One photon, from 10<sup>−2</sup> metres to 10<sup>20</sup> and home</p></div>`;
    this.opening = root.querySelector('.opening');
    this.caption = root.querySelector('.caption');
    this.closing = root.querySelector('.closing');
    this.current = null;
  }

  update(t, captions = true) {
    show(this.opening, window01(1.2, 2.4, 4.0, 5.2, t));
    show(this.closing, window01(98.9, 100.6, 103.1, 103.9, t));
    const c = captions ? CAPTIONS.find((q) => t >= q.a && t <= q.b) : null;
    if (c && c !== this.current) {
      this.current = c;
      this.caption.querySelector('.name').innerHTML = `<span>${c.n}</span>${c.name}`;
      this.caption.querySelector('.line').textContent = c.line;
    }
    show(this.caption, c ? window01(c.a, c.a + 0.8, c.b - 0.9, c.b, t) : 0);
  }
}
