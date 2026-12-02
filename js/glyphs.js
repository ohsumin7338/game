/* ZERO BREACH 전용 표제 글자. 폰트 파일 없이 선으로 직접 그린 대문자와 숫자다. */
(function () {
  'use strict';
  const ZB = window.ZB;
  /* [폭, 경로] — 높이 100, 선 굵기 20 기준 */
  const G = {
    A: [64, 'M10 100V26L26 10H38L54 26V100M10 64H54'], B: [64, 'M10 10H42L53 21V39L42 50H10M42 50L54 62V79L43 90H10V10'],
    C: [62, 'M62 10H24L10 24V76L24 90H62'], D: [64, 'M10 10H38L54 26V74L38 90H10Z'],
    E: [58, 'M58 10H10V90H58M10 50H50'], F: [58, 'M58 10H10V100M10 52H50'],
    G: [64, 'M62 10H24L10 24V76L24 90H54V50H32'], H: [64, 'M10 0V100M54 0V100M10 50H54'],
    I: [20, 'M10 0V100'], J: [54, 'M44 0V76L30 90H0'], K: [64, 'M10 0V100M58 0L20 50L60 100M10 50H22'],
    L: [56, 'M10 0V90H56'], M: [82, 'M10 100V10H21L41 46L61 10H72V100'], N: [68, 'M10 100V10H22L46 90H58V0'],
    O: [64, 'M24 10H40L54 24V76L40 90H24L10 76V24Z'], P: [62, 'M10 100V10H40L52 22V46L40 58H10'],
    Q: [66, 'M24 10H40L54 24V76L40 90H24L10 76V24ZM36 66L62 100'], R: [64, 'M10 100V10H41L53 22V44L41 56H10M34 56L54 78V100'],
    S: [62, 'M60 10H22L10 22V38L22 50H40L52 62V78L40 90H2'], T: [62, 'M0 10H62M31 10V100'],
    U: [64, 'M10 0V76L24 90H40L54 76V0'], V: [66, 'M10 0V56L33 86L56 56V0'],
    W: [84, 'M10 0V90H21L42 54L63 90H74V0'], X: [66, 'M8 0L58 100M58 0L8 100'], Y: [64, 'M10 0V34L32 56L54 34V0M32 54V100'],
    Z: [62, 'M2 10H50L14 90H60'],
    0: [64, 'M24 10H40L54 24V76L40 90H24L10 76V24Z'], 1: [36, 'M2 24L24 10V100'], 2: [62, 'M2 10H40L52 22V38L12 74V90H62'],
    3: [62, 'M2 10H40L52 22V38L40 50H18M40 50L52 62V78L40 90H2'], 4: [64, 'M12 0V62H64M48 34V100'],
    5: [62, 'M60 10H12V46H40L52 58V78L40 90H2'], 6: [64, 'M58 10H24L10 24V76L24 90H42L54 78V58L42 46H10'],
    7: [60, 'M0 10H50V28L24 100'], 8: [64, 'M22 10H42L53 21V39L42 50H22L11 39V21ZM22 50L10 62V78L22 90H42L54 78V62L42 50'],
    9: [64, 'M6 90H40L54 76V24L40 10H22L10 22V42L22 54H54']
  };
  const GAP = 12, SPACE = 34, SLANT = Math.tan((10 * Math.PI) / 180);

  function layout(text) {
    let x = 0;
    const parts = [];
    for (const ch of text.toUpperCase()) {
      if (ch === ' ') { x += SPACE; continue; }
      const g = G[ch];
      if (!g) continue;
      parts.push({ ch, x, w: g[0], d: g[1] });
      x += g[0] + GAP;
    }
    return { parts, width: Math.max(0, x - GAP) };
  }
  const paths = (l) => l.parts.map((p) => `<path transform="translate(${p.x} 0)" d="${p.d}"/>`).join('');

  /* 기울어진 제목을 인라인 SVG로 반환. 높이는 CSS의 font-size(1em = 글자 높이)로 조절한다. */
  function svg(text, cls, label) {
    const l = layout(text), skew = 100 * SLANT, w = l.width + skew;
    return `<svg class="glyph ${cls || ''}" viewBox="0 0 ${w.toFixed(1)} 100" style="width:${(w / 100).toFixed(3)}em" role="img" aria-label="${label || text}">` +
      `<g transform="translate(${skew.toFixed(1)} 0) skewX(-10)" fill="none" stroke="currentColor" stroke-width="20" stroke-miterlimit="6">${paths(l)}</g></svg>`;
  }

  /* 타이틀 로고: BREACH를 가르는 사선 균열과 ZERO의 O 안에 남은 코어 */
  function logo() {
    const a = layout('ZERO'), b = layout('BREACH');
    const k = 1.42, w = b.width + 42;
    const o = a.parts[3];
    const ox = (o.x + 32) * k, oy = 50 * k;
    return `<svg class="logo" viewBox="0 0 ${w} 262" role="img" aria-label="ZERO BREACH">
      <defs>
        <clipPath id="lg-top"><path d="M-40 -10H${w + 60}V30L-40 62Z"/></clipPath>
        <clipPath id="lg-bot"><path d="M-40 69L${w + 60} 37V140H-40Z"/></clipPath>
      </defs>
      <g transform="translate(46 0) skewX(-10)" fill="none" stroke-width="20" stroke-miterlimit="6">
        <g transform="scale(${k})" stroke="#F4F7FB">${paths(a)}</g>
        <path d="M${ox} ${oy - 24}L${ox + 13} ${oy - 12}V${oy + 12}L${ox} ${oy + 24}L${ox - 13} ${oy + 12}V${oy - 12}Z" fill="#FFAA32"/>
        <g transform="translate(0 158)">
          <g clip-path="url(#lg-top)"><g transform="translate(7 0)" stroke="#F4F7FB">${paths(b)}</g></g>
          <g clip-path="url(#lg-bot)" stroke="#F4F7FB">${paths(b)}</g>
          <path d="M-26 64.5L${b.width + 34} 37.5L${b.width + 34} 40.5L-26 68.5Z" fill="#FFAA32"/>
        </g>
      </g></svg>`;
  }

  ZB.glyphs = { svg, logo, layout, data: G };
})();
