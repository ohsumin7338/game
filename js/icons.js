/* 직접 그린 SVG 아이콘과 등급 엠블럼 */
(function () {
  'use strict';
  const ZB = window.ZB;
  const wrap = (body, extra) => `<svg class="icon" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="miter" ${extra || ''}>${body}</svg>`;

  const icons = {
    play: wrap('<path d="M13 7L39 24L13 41Z" fill="currentColor" stroke="none"/>'),
    book: wrap('<path d="M24 13L18 8H5V38H18L24 42L30 38H43V8H30Z"/><path d="M24 13V42M11 17H18M11 25H18M30 17H37M30 25H37"/>'),
    training: wrap('<circle cx="24" cy="24" r="15"/><path d="M24 3V15M24 33V45M3 24H15M33 24H45"/><circle cx="24" cy="24" r="2.6" fill="currentColor" stroke="none"/>'),
    records: wrap('<path d="M6 42H42M11 42V27H18V42M21 42V8H28V42M31 42V18H38V42"/>'),
    settings: wrap('<path d="M6 13H24M34 13H42M6 35H14M24 35H42"/><path d="M24 7H34V19H24ZM14 29H24V41H14Z"/>'),
    pause: wrap('<path d="M12 8H20V40H12ZM28 8H36V40H28Z" fill="currentColor" stroke="none"/>'),
    restart: wrap('<path d="M39 15A17 17 0 1 0 41 27"/><path d="M41 5V17H29"/>'),
    home: wrap('<path d="M6 23L24 7L42 23M11 20V41H37V20"/>'),
    back: wrap('<path d="M28 9L13 24L28 39M14 24H42"/>'),
    next: wrap('<path d="M20 9L35 24L20 39M34 24H6"/>'),
    check: wrap('<path d="M8 25L19 36L40 12" stroke-width="6"/>'),
    cross: wrap('<path d="M10 10L38 38M38 10L10 38" stroke-width="5"/>'),
    download: wrap('<path d="M24 5V30M13 20L24 31L35 20M7 35V42H41V35"/>'),
    lab: wrap('<path d="M18 5H30M20 5V19L8 42H40L28 19V5M14 31H34"/>'),
    scan: wrap('<path d="M24 24L24 6A18 18 0 0 1 41 18Z" fill="currentColor" stroke="none" opacity=".55"/><circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="9"/><path d="M24 24V6M24 24L41 18"/>'),
    firewall: wrap('<path d="M24 4L41 10V24C41 34 34 41 24 45C14 41 7 34 7 24V10Z"/><path d="M8 18H40M8 30H39M24 6V18M16 18V30M32 18V30M24 30V43" stroke-width="2.6"/>'),
    emp: wrap('<path d="M27 11L16 26H23L20 37L32 21H25Z" fill="currentColor" stroke="none"/><path d="M14 8A19 19 0 0 0 14 40M34 8A19 19 0 0 1 34 40"/>')
  };

  const RANK = {
    S: { c: '#FFAA32', d: '#8A4F06', wings: 3 }, A: { c: '#65DEFA', d: '#14607A', wings: 2 },
    B: { c: '#A8B9CE', d: '#43556E', wings: 1 }, C: { c: '#7F95AF', d: '#2E4058', wings: 0 },
    F: { c: '#FF475D', d: '#6B1422', wings: 0 }
  };
  /* 육각 방패 + 등급이 높을수록 늘어나는 날개. F는 방패가 갈라진다. */
  function emblem(id) {
    const r = RANK[id], g = ZB.glyphs.data[id];
    const wing = (i) => {
      const y = 62 + i * 22, x = 44 - i * 3, len = 40 - i * 9;
      const d = `M${x} ${y}L${x - len} ${y - 16}L${x - len + 10} ${y + 2}L${x} ${y + 15}Z`;
      return `<path d="${d}"/><path d="${d}" transform="translate(200 0) scale(-1 1)"/>`;
    };
    const wings = Array.from({ length: r.wings }, (_, i) => wing(i)).join('');
    const crack = id === 'F' ? '<path d="M128 8L104 52L122 78L92 112L108 140L90 196" fill="none" stroke="#0B111C" stroke-width="7"/>' : '';
    return `<svg class="emblem" viewBox="0 0 200 200" role="img" aria-label="${id} 등급">
      <g fill="${r.c}">${wings}</g>
      <path d="M100 8L154 38V116L100 190L46 116V38Z" fill="${r.c}"/>
      <path d="M100 18L145 43V112L100 174L55 112V43Z" fill="#0B111C"/>
      <path d="M100 25L139 47V110L100 163L61 110V47Z" fill="${r.d}"/>
      <path d="M100 25L139 47V72L61 98V47Z" fill="#fff" opacity=".1"/>
      <g transform="translate(${100 - g[0] * 0.33} 56) scale(.66)" fill="none" stroke="#F4F7FB" stroke-width="20" stroke-miterlimit="6"><path d="${g[1]}"/></g>${crack}</svg>`;
  }
  ZB.icons = icons;
  ZB.emblem = emblem;
})();
