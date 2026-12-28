/* AhoyBoard themes. The only place that knows about any single theme.

   To add a theme, add one entry to AHOY_THEMES. Nothing else needs to change:
   the picker, the previews, the fonts and the tests all read this list.

   An entry has:
     id, name      id is what gets saved, so keep it stable
     look          type and shape. Only what differs from AHOY_BASE
     fonts         files in /fonts, loaded only while the theme is active or previewed:
                   [family, file, weight, style, options]
                     ext: 1       there is a Latin Extended file too (body fonts: names, places, tasks)
                     fallback: 1  only used where the system font is missing, so never preloaded
     light, dark   colours. Required: bg surface text muted border accent success warning danger
                   chart1 (line) chart2 (reference line) chart3 (points).
                   Optional, with the default in brackets:
                     hero heroText heroMuted heroAccent   the greeting card (surface text muted accent)
                     rule                                 divider lines inside cards (border)
                     active activeText                    today, progress bar (text, bg)
                     panel panelBorder                    dialogs (surface, border)
                     pill                                 labels on the inspiration image (surface)
                     scrim hover shadow focus             (from bg and text)
     motif         an SVG drawn in the lower right corner of the greeting card. {name} is replaced by
                   that colour. A mode can have its own motif by putting it in light or dark.

   Colours become CSS variables (heroText -> --hero-text) that style.css uses. Plain ES5. */

(function () {
  var SYSTEM = '"Helvetica Neue", Helvetica, Inter, Arial, sans-serif';
  var HELVETICA = '"Helvetica Neue", Helvetica, Arimo, Arial, sans-serif';
  var ARIMO = [['Arimo', 'arimo-400', 400, 'normal', { ext: 1, fallback: 1 }], ['Arimo', 'arimo-700', 700, 'normal', { ext: 1, fallback: 1 }]];

  // Type and shape of the default look. Every theme starts from these.
  window.AHOY_BASE = {
    fontBody: SYSTEM, fontDisplay: SYSTEM, fontNumber: SYSTEM, fontBrand: SYSTEM, fontTime: 'inherit',
    // the greeting: size and line height in px, chosen so its longest first line fits
    displaySize: 56, displayLine: 60, displayWeight: 700, displayStyle: 'normal', displayTracking: '-0.03em', displayShadow: 'none',
    displayFigures: '"tnum"',               // digits inside the greeting; prices and tables always line up
    timeWeight: 'inherit',
    headingWeight: 700, headingTracking: '-0.01em',
    priceSize: 48, priceWeight: 700, priceStyle: 'normal', priceTracking: '-0.02em',
    tempSize: 112, tempWeight: 400, tempTracking: '-0.05em',
    strong: 700, medium: 600,
    labelWeight: 600, labelCase: 'uppercase', labelTracking: '0.12em', captionSize: 12,
    brandSize: 17, brandWeight: 700, brandTracking: '-0.02em',
    radius: '24px', radiusSmall: '12px', radiusField: '16px', radiusPill: '9999px',
    borderWidth: '0', borderStyle: 'solid', cardShadow: 'none',
    padX: 32, heroPadX: 32, gap: 16,
    motifSize: '0 0', pattern: 'none', patternSize: 'auto'
  };

  // A bar of the Focus fan: x, top, height, angle, colour.
  function bar(x, y, h, a, c) { return '<rect x="' + x + '" y="' + y + '" width="7" height="' + h + '" fill="' + c + '" transform="rotate(' + a + ' ' + (x + 3.5) + ' ' + (y + h / 2) + ')"/>'; }
  function flower(x, y, r) {
    var s = '';
    for (var k = 0; k < 6; k++) s += '<ellipse cx="' + x + '" cy="' + (y - r) + '" rx="' + (r * 0.56) + '" ry="' + (r * 0.82) + '" fill="{heroAccent}" transform="rotate(' + (k * 60 + 10) + ' ' + x + ' ' + y + ')"/>';
    return s + '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.44) + '" fill="{hero}"/>';
  }
  function svg(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>'; }
  function grooves() {
    var s = '';
    for (var k = 0; k < 14; k++) s += '<circle cx="' + (170 + k * 0.5) + '" cy="' + (132 - k * 0.4) + '" r="' + (28 + k * 7) + '"/>';
    return '<g fill="none" stroke="{heroText}" stroke-width="1.4">' + s + '</g><circle cx="170" cy="132" r="20" fill="{heroText}"/><circle cx="170" cy="132" r="3" fill="{hero}"/>';
  }
  function fan() {
    var s = '';
    for (var k = 0; k < 13; k++) s += bar(30 + k * 17, 22 + Math.abs(k - 6) * 3, 118, 30 - k * 5, k === 4 ? '{fanMark}' : '{heroText}');
    return s;
  }
  // Paper specks: fixed positions, so the paper never changes between loads.
  function specks(n, w, h, seed, max) {
    var s = '', r = seed;
    function next() { r = (r * 16807) % 2147483647; return r / 2147483647; }
    for (var k = 0; k < n; k++) s += '<circle cx="' + (next() * w).toFixed(1) + '" cy="' + (next() * h).toFixed(1) + '" r="' + (0.3 + next() * max).toFixed(2) + '"/>';
    return s;
  }
  function rings() {
    var s = '';
    for (var k = 0; k < 7; k++) s += '<rect x="' + (8 + k * 8) + '" y="' + (8 + k * 8) + '" width="' + (214 - k * 16) + '" height="' + (128 - k * 16) + '" rx="' + (64 - k * 8) + '"/>';
    return '<g fill="none" stroke="{heroText}" stroke-width="2.4">' + s + '</g>';
  }

  window.AHOY_THEMES = [
    {
      id: 'default', name: 'Default',
      light: {
        bg: '#FFFFFF', surface: '#F2F2F2', text: '#0A0A0A', muted: '#6B6B6B', border: '#E0E0E0', accent: '#D7261E',
        success: '#0E9F7E', warning: '#8A5200', danger: '#D7261E', chart1: '#0A0A0A', chart2: '#BDBDBD', chart3: '#0A0A0A',
        panel: '#FFFFFF', pill: 'rgba(255,255,255,.9)', shadow: '0 12px 32px -12px rgba(0,0,0,.25)'
      },
      dark: {
        bg: '#000000', surface: '#141414', text: '#F5F5F5', muted: '#8E8E8E', border: '#262626', accent: '#FF453A',
        success: '#63E6BE', warning: '#FFB340', danger: '#FF453A', chart1: '#F5F5F5', chart2: '#3A3A3A', chart3: '#F5F5F5',
        panelBorder: '#3A3A3A', pill: 'rgba(0,0,0,.78)', hover: 'rgba(255,255,255,.1)', shadow: '0 12px 32px -12px rgba(0,0,0,.8)'
      }
    },
    {
      id: 'block', name: 'Block',
      look: {
        fontBody: 'Archivo, Arial, sans-serif', fontDisplay: '"Gasoek One", "Arial Black", sans-serif', fontNumber: '"Gasoek One", "Arial Black", sans-serif', fontBrand: '"Gasoek One", "Arial Black", sans-serif',
        displaySize: 50, displayLine: 56, displayWeight: 400, displayTracking: '0', headingWeight: 400, headingTracking: '0',
        priceSize: 46, priceWeight: 400, priceTracking: '0', tempSize: 104, tempTracking: '0', medium: 700,
        labelWeight: 700, labelTracking: '0.04em', brandWeight: 400, brandTracking: '0',
        radius: '36px 36px 0 0', radiusSmall: '12px 12px 0 0', radiusField: '16px 16px 0 0', motifSize: '172px 172px'
      },
      fonts: [['Gasoek One', 'gasoek-one-400', 400, 'normal'], ['Archivo', 'archivo-400', 400, 'normal', { ext: 1 }], ['Archivo', 'archivo-700', 700, 'normal', { ext: 1 }]],
      motif: svg(172, 172, '<g fill="{heroAccent}" transform="translate(78 84) rotate(12)"><path d="M-10-60h20V60h-20z"/><path d="M-10-60h20V60h-20z" transform="rotate(45)"/><path d="M-10-60h20V60h-20z" transform="rotate(90)"/><path d="M-10-60h20V60h-20z" transform="rotate(135)"/></g>'),
      light: {
        bg: '#F9F6EF', surface: '#ECE6D6', text: '#111110', muted: '#5C574B', border: '#111110', accent: '#BF2A05',
        success: '#1B7A3D', warning: '#7F5300', danger: '#BF2A05', chart1: '#111110', chart2: '#F03C10', chart3: '#BF2A05',
        hero: '#111110', heroText: '#F9F6EF', heroMuted: '#B3AD9E', heroAccent: '#F03C10', rule: '#CFC7B2', active: '#BF2A05', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#131313', surface: '#201F1C', text: '#FFF6E7', muted: '#ABA496', border: '#FFF6E7', accent: '#EBFF42',
        success: '#7BE08A', warning: '#FFC24A', danger: '#FF7A5C', chart1: '#FFF6E7', chart2: '#EBFF42', chart3: '#EBFF42',
        hero: '#FFF6E7', heroText: '#131313', heroMuted: '#5F5A4F', heroAccent: '#131313', rule: '#3B3934', active: '#EBFF42', activeText: '#131313'
      }
    },
    {
      id: 'brut', name: 'Japanese Brut',
      look: {
        fontBody: HELVETICA, fontDisplay: '"Dela Gothic One", "Arial Black", sans-serif', displayFigures: '"pnum"', fontNumber: HELVETICA, fontBrand: '"Dela Gothic One", "Arial Black", sans-serif',
        displaySize: 46, displayLine: 54, displayWeight: 400, displayTracking: '-0.02em', headingWeight: 400, headingTracking: '-0.02em',
        priceSize: 52, priceTracking: '-0.04em', tempWeight: 700, tempTracking: '-0.06em', medium: 700,
        labelWeight: 700, labelCase: 'none', labelTracking: '0', brandSize: 16, brandWeight: 400,
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', borderWidth: '3px', motifSize: '280px 172px'
      },
      fonts: [['Dela Gothic One', 'dela-gothic-one-400', 400, 'normal']].concat(ARIMO),
      motif: svg(280, 172, '<path d="M108 172a72 72 0 0 1 144 0z" fill="{heroText}"/><circle cx="204" cy="142" r="13" fill="{hero}"/><path d="M0 172v-22h84v22zM0 140v-22h84v22z" fill="{heroText}"/><circle cx="42" cy="88" r="17" fill="{heroAccent}"/>'),
      light: {
        bg: '#F1E9C6', surface: '#F1E9C6', text: '#191714', muted: '#5E5742', border: '#191714', accent: '#BE2717',
        success: '#2F6B3A', warning: '#8F4A08', danger: '#BE2717', chart1: '#191714', chart2: '#ED742D', chart3: '#BE2717',
        hero: '#CF2E1F', heroText: '#FFF6D9', heroMuted: '#FFF6D9', heroAccent: '#191714', active: '#BE2717', activeText: '#FFF6D9', rule: '#191714'
      },
      dark: {
        bg: '#1C3D76', surface: '#1C3D76', text: '#E0F9B4', muted: '#B4CBA6', border: '#E0F9B4', accent: '#FF9C86',
        success: '#8FE39B', warning: '#FFD27A', danger: '#FF9C86', chart1: '#E0F9B4', chart2: '#FF7357', chart3: '#FF9C86',
        hero: '#E0F9B4', heroText: '#1C3D76', heroMuted: '#1C3D76', heroAccent: '#B3341C', active: '#FF9C86', activeText: '#1C3D76', rule: '#7F9F9A'
      }
    },
    {
      id: 'garden', name: 'Garden',
      look: {
        fontBody: HELVETICA, fontDisplay: '"Bodoni Moda", "Bodoni 72", Didot, Georgia, serif', fontNumber: '"Bodoni Moda", "Bodoni 72", Didot, Georgia, serif', fontBrand: '"Bodoni Moda", "Bodoni 72", Didot, Georgia, serif',
        displaySize: 59, displayLine: 64, displayStyle: 'italic', displayTracking: '-0.01em', headingTracking: '0',
        priceSize: 52, priceStyle: 'italic', priceTracking: '-0.01em', tempWeight: 700, tempTracking: '-0.07em',
        labelCase: 'none', labelTracking: '0', labelWeight: 400, brandSize: 20, brandTracking: '0',
        radius: '32px', radiusSmall: '16px', borderWidth: '1px', motifSize: '250px 180px'
      },
      fonts: [['Bodoni Moda', 'bodoni-moda-700i', 700, 'italic']].concat(ARIMO),
      motif: svg(250, 180, '<g fill="none" stroke="{leaf}" stroke-width="3" stroke-linecap="round"><path d="M176 184c-14-44 26-66 8-116"/><path d="M172 162c-34-10-58-30-66-62"/><path d="M176 176c22-16 40-26 50-48"/></g><g fill="{leaf}"><path d="M186 116c14-22 34-24 40-22-2 18-18 30-40 22z"/><path d="M134 142c-26 6-38-6-40-12 14-8 32-4 40 12z"/><path d="M168 146c-16-18-14-34-10-38 12 6 18 24 10 38z"/></g>' + flower(182, 52, 23) + flower(104, 88, 14) + flower(226, 122, 11)),
      light: {
        bg: '#F7F1E6', surface: '#FFFBF3', text: '#181516', muted: '#655E57', border: '#E3D9C6', accent: '#CC2318',
        success: '#1F7A4B', warning: '#8A5A00', danger: '#CC2318', chart1: '#2449B6', chart2: '#C9BDA6', chart3: '#CC2318',
        active: '#CC2318', activeText: '#FFFFFF', leaf: '#2449B6'
      },
      dark: {
        bg: '#123E30', surface: '#0C3226', text: '#FBF2CE', muted: '#A9BFA6', border: '#2B5A49', accent: '#FAACC3',
        success: '#82D781', warning: '#F4C667', danger: '#FF9C94', chart1: '#82D781', chart2: '#4F7F6B', chart3: '#FAACC3',
        active: '#FAACC3', activeText: '#0C3226', leaf: '#82D781'
      }
    },
    {
      id: 'calendar', name: 'Calendar',
      look: {
        fontBody: HELVETICA, fontDisplay: HELVETICA, fontNumber: HELVETICA, fontBrand: HELVETICA,
        displaySize: 66, displayLine: 70, displayWeight: 400, displayTracking: '-0.05em', headingWeight: 400, headingTracking: '-0.03em',
        priceSize: 54, priceWeight: 400, priceTracking: '-0.045em', strong: 500, medium: 500,
        labelCase: 'none', labelTracking: '0', labelWeight: 400, brandWeight: 400, brandSize: 18, brandTracking: '-0.03em',
        radius: '0', radiusSmall: '0', radiusField: '0', borderWidth: '1px 0 0', padX: 0, heroPadX: 0, gap: 32, motifSize: '430px 158px'
      },
      fonts: ARIMO,
      motif: svg(430, 158, '<g stroke="{border}" stroke-width="1" stroke-dasharray="4 4"><path d="M0 30.5H430M0 62.5H430M0 128.5H430"/></g><path d="M170 128.5a62 62 0 0 1 124 0z" fill="{heroAccent}" fill-opacity=".22"/><path d="M232 66V6M392 128V84" stroke="{heroAccent}"/><g fill="{heroAccent}"><circle cx="232" cy="96" r="3.5"/><path d="M231.5 66h1v30h-1z"/><circle cx="392" cy="128.5" r="3.5"/></g>'),
      light: {
        bg: '#A8C7B4', surface: '#A8C7B4', text: '#000000', muted: '#2F4237', border: '#5F7F6C', accent: '#8F0B32',
        success: '#0C4F2C', warning: '#5E3B00', danger: '#8F0B32', chart1: '#000000', chart2: '#4C6654', chart3: '#8F0B32',
        rule: '#7A9885', active: '#8F0B32', activeText: '#FFFFFF'
      },
      dark: {
        bg: '#40302A', surface: '#40302A', text: '#FFFFFF', muted: '#CBBDB6', border: '#938885', accent: '#F5A3AE',
        success: '#A5D9B0', warning: '#F1C983', danger: '#F5A3AE', chart1: '#FFFFFF', chart2: '#938885', chart3: '#F5A3AE',
        rule: '#72635C', active: '#F5A3AE', activeText: '#40302A'
      }
    },
    {
      id: 'print', name: 'Screen print',
      look: {
        fontBody: 'Archivo, Arial, sans-serif', fontDisplay: 'Archivo, "Arial Black", sans-serif', fontNumber: 'Archivo, "Arial Black", sans-serif', fontBrand: 'Archivo, "Arial Black", sans-serif',
        displaySize: 54, displayLine: 58, displayWeight: 900, displayStyle: 'italic', headingWeight: 900,
        priceWeight: 900, priceStyle: 'italic', priceTracking: '-0.03em', tempWeight: 900, tempSize: 104, medium: 700,
        labelCase: 'none', labelTracking: '0', labelWeight: 700, brandWeight: 900,
        radius: '0 44px 0 44px', radiusSmall: '0 12px 0 12px', radiusField: '0 16px 0 16px', motifSize: '300px 176px'
      },
      fonts: [['Archivo', 'archivo-900i', 900, 'italic'], ['Archivo', 'archivo-400', 400, 'normal', { ext: 1 }], ['Archivo', 'archivo-700', 700, 'normal', { ext: 1 }]],
      // A ribbon over a disc; where they cross, the overprint colour.
      motif: svg(300, 176, '<defs><clipPath id="d"><circle cx="212" cy="96" r="58"/></clipPath></defs><circle cx="212" cy="96" r="58" fill="{inkB}"/><path d="M30 176C44 84 118 44 176 92s96 38 124-24v52c-34 48-92 56-142 14s-70-14-76 42z" fill="{inkA}"/><path d="M30 176C44 84 118 44 176 92s96 38 124-24v52c-34 48-92 56-142 14s-70-14-76 42z" fill="{inkMix}" clip-path="url(#d)"/>'),
      light: {
        bg: '#FCF5E9', surface: '#F6E9D2', text: '#123C60', muted: '#4B6378', border: '#123C60', accent: '#BF3A06',
        success: '#1D7050', warning: '#8A5300', danger: '#BF3A06', chart1: '#123C60', chart2: '#F3571B', chart3: '#BF3A06',
        hero: '#FFA009', heroText: '#123C60', heroMuted: '#123C60', heroAccent: '#8E2500', rule: '#DBC9A6', active: '#123C60', activeText: '#FFA009',
        inkA: '#F3571B', inkB: '#FCF5E9', inkMix: '#123C60'
      },
      dark: {
        bg: '#15131B', surface: '#211E2B', text: '#F4FC3F', muted: '#B5B98A', border: '#3577F8', accent: '#F991CC',
        success: '#7CE3B0', warning: '#FFC24A', danger: '#FF8A9A', chart1: '#F4FC3F', chart2: '#3577F8', chart3: '#F991CC',
        hero: '#F991CC', heroText: '#15131B', heroMuted: '#15131B', heroAccent: '#15131B', rule: '#3A3650', active: '#F991CC', activeText: '#15131B',
        inkA: '#3577F8', inkB: '#F4FC3F', inkMix: '#15131B'
      }
    },
    {
      id: 'echo', name: 'Echo',
      look: {
        fontBody: 'Jost, Futura, "Century Gothic", sans-serif', fontDisplay: 'Righteous, Futura, "Century Gothic", sans-serif', fontNumber: 'Jost, Futura, "Century Gothic", sans-serif', fontBrand: 'Righteous, Futura, "Century Gothic", sans-serif',
        displaySize: 57, displayLine: 62, displayWeight: 400, displayTracking: '0', headingWeight: 400, headingTracking: '0',
        priceTracking: '-0.01em', tempWeight: 700, medium: 700,
        labelTracking: '0.06em', labelWeight: 700, captionSize: 13, brandSize: 18, brandWeight: 400, brandTracking: '0',
        radius: '40px', radiusSmall: '16px',
        cardShadow: 'inset 0 0 0 1.5px var(--border), inset 0 0 0 4.5px var(--surface), inset 0 0 0 6px var(--border), inset 0 0 0 9px var(--surface), inset 0 0 0 10.5px var(--border)',
        padX: 36, heroPadX: 36, motifSize: '256px 172px'
      },
      fonts: [['Righteous', 'righteous-400', 400, 'normal'], ['Jost', 'jost-400', 400, 'normal', { ext: 1 }], ['Jost', 'jost-700', 700, 'normal', { ext: 1 }]],
      motif: svg(256, 172, rings()),
      light: {
        bg: '#CBDDF9', surface: '#DDE9FC', text: '#172784', muted: '#45539B', border: '#172784', accent: '#AE2E05',
        success: '#17664A', warning: '#7A4A00', danger: '#AE2E05', chart1: '#172784', chart2: '#FA4D18', chart3: '#AE2E05',
        rule: '#A9BDE6', active: '#172784', activeText: '#DDE9FC'
      },
      dark: {
        bg: '#25143F', surface: '#301C50', text: '#FFB6D7', muted: '#C795BF', border: '#FFB6D7', accent: '#E0FF52',
        success: '#9BE8A5', warning: '#FFCB6B', danger: '#FF9090', chart1: '#FFB6D7', chart2: '#E0FF52', chart3: '#E0FF52',
        rule: '#5B3E7C', active: '#E0FF52', activeText: '#25143F'
      }
    },
    {
      id: 'bleed', name: 'Ink bleed',
      look: {
        fontBody: '"M PLUS Rounded 1c", "Arial Rounded MT Bold", Arial, sans-serif', fontDisplay: '"M PLUS Rounded 1c", "Arial Rounded MT Bold", Arial, sans-serif', fontNumber: '"M PLUS Rounded 1c", "Arial Rounded MT Bold", Arial, sans-serif', fontBrand: '"M PLUS Rounded 1c", "Arial Rounded MT Bold", Arial, sans-serif',
        displaySize: 54, displayLine: 60, displayWeight: 800, displayShadow: '0 0 2px var(--hero-text)', headingWeight: 800, headingTracking: '-0.02em',
        priceSize: 46, priceWeight: 800, priceTracking: '-0.03em', tempSize: 100, tempWeight: 700, medium: 700,
        labelTracking: '0.03em', labelWeight: 700, brandWeight: 800,
        radius: '8px', radiusSmall: '6px', radiusField: '8px', motifSize: '240px 170px', patternSize: '220px 220px'
      },
      fonts: [['M PLUS Rounded 1c', 'mplus-rounded-800', 800, 'normal'], ['M PLUS Rounded 1c', 'mplus-rounded-400', 400, 'normal', { ext: 1 }], ['M PLUS Rounded 1c', 'mplus-rounded-700', 700, 'normal', { ext: 1 }]],
      // Two drops of ink that soaked into the paper, and the paper itself.
      motif: svg(240, 170, '<defs><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter></defs><g fill="{heroText}" fill-opacity=".28">' + specks(46, 240, 170, 71, 0.9) + '</g><g filter="url(#b)"><circle cx="136" cy="92" r="46" fill="{heroText}"/><circle cx="60" cy="128" r="15" fill="{heroAccent}"/><circle cx="204" cy="40" r="9" fill="{heroText}"/></g>'),
      pattern: svg(220, 220, '<g fill="{text}" fill-opacity=".22">' + specks(110, 220, 220, 9, 0.8) + '</g>'),
      light: {
        bg: '#D7B68A', surface: '#E0C39C', text: '#282119', muted: '#5A4632', border: '#B9976B', accent: '#690B24',
        success: '#1F5230', warning: '#5F3A00', danger: '#690B24', chart1: '#282119', chart2: '#8A6A45', chart3: '#690B24',
        active: '#690B24', activeText: '#F8E3C8'
      },
      dark: {
        bg: '#141415', surface: '#1F1F20', text: '#F1EEE9', muted: '#BDB8AB', border: '#38373A', accent: '#D7B68A',
        success: '#9CCFA0', warning: '#E8C06A', danger: '#F0A08C', chart1: '#F1EEE9', chart2: '#7B776D', chart3: '#D7B68A',
        active: '#D7B68A', activeText: '#141415'
      }
    },
    {
      id: 'sun', name: 'Sun',
      look: {
        fontBody: '"Hanken Grotesk", "Helvetica Neue", Helvetica, Arial, sans-serif', fontDisplay: '"Hanken Grotesk", "Helvetica Neue", Helvetica, Arial, sans-serif', fontNumber: '"Hanken Grotesk", "Helvetica Neue", Helvetica, Arial, sans-serif', fontBrand: '"Hanken Grotesk", "Helvetica Neue", Helvetica, Arial, sans-serif',
        displaySize: 62, displayLine: 68, displayWeight: 600, displayTracking: '-0.04em', headingWeight: 600, headingTracking: '-0.02em',
        // a long flat shadow, like something standing in low sun
        displayShadow: '1px 1px 0 var(--cast), 2px 2px 0 var(--cast), 3px 3px 0 var(--cast), 4px 4px 0 var(--cast), 5px 5px 0 var(--cast)',
        priceSize: 54, priceWeight: 600, priceTracking: '-0.04em', strong: 600,
        labelCase: 'none', labelTracking: '0', labelWeight: 400, brandWeight: 600, brandSize: 18,
        radius: '0', radiusSmall: '0', radiusField: '0', borderWidth: '2px 0 0', motifSize: '190px 176px'
      },
      fonts: [['Hanken Grotesk', 'hanken-grotesk-600', 600, 'normal', { ext: 1 }], ['Hanken Grotesk', 'hanken-grotesk-400', 400, 'normal', { ext: 1 }]],
      light: {
        bg: '#FFD24D', surface: '#FFDD78', text: '#13110F', muted: '#5B4510', border: '#13110F', accent: '#A82105',
        success: '#1D5F2E', warning: '#6B3A00', danger: '#A82105', chart1: '#13110F', chart2: '#FC9118', chart3: '#A82105',
        rule: '#D9A93A', active: '#A82105', activeText: '#FFFFFF', cast: '#FC9118',
        motif: svg(190, 176, '<circle cx="96" cy="84" r="62" fill="#FC3B1A"/>')
      },
      dark: {
        bg: '#171B4A', surface: '#20265E', text: '#F5F0D8', muted: '#A9ABCB', border: '#6A71C9', accent: '#FFD24D',
        success: '#8FDDB0', warning: '#FFB65C', danger: '#FF9A86', chart1: '#F5F0D8', chart2: '#6A71C9', chart3: '#FFD24D',
        rule: '#40469F', active: '#FFD24D', activeText: '#171B4A', cast: '#343C89',
        motif: svg(190, 176, '<circle cx="96" cy="84" r="62" fill="#F5F0D8"/><circle cx="117" cy="75" r="60" fill="#40469F"/>')
      }
    },
    {
      id: 'sidea', name: 'Side A',
      look: {
        fontBody: HELVETICA, fontDisplay: HELVETICA, fontNumber: HELVETICA, fontBrand: HELVETICA,
        displaySize: 66, displayLine: 70, displayWeight: 400, displayTracking: '-0.045em', headingWeight: 400, headingTracking: '-0.03em',
        priceSize: 54, priceWeight: 400, priceTracking: '-0.04em', strong: 500, medium: 500,
        labelCase: 'none', labelTracking: '0', labelWeight: 400, brandWeight: 400, brandSize: 18, brandTracking: '-0.03em',
        radius: '4px', radiusSmall: '4px', radiusField: '4px', motifSize: '290px 210px'
      },
      fonts: ARIMO,
      motif: svg(290, 210, grooves()),
      light: {
        bg: '#F68DB5', surface: '#F9A6C5', text: '#131119', muted: '#4A1F33', border: '#131119', accent: '#131119',
        success: '#0B4A2C', warning: '#5A2F00', danger: '#7A0016', chart1: '#131119', chart2: '#8E3F62', chart3: '#131119',
        hero: '#131119', heroText: '#F68DB5', heroMuted: '#D18CAA', heroAccent: '#F68DB5', rule: '#CF6C94'
      },
      dark: {
        bg: '#131119', surface: '#1D1A26', text: '#F68DB5', muted: '#C4819D', border: '#6A364E', accent: '#F68DB5',
        success: '#8FE0B0', warning: '#FFC873', danger: '#FF8C7A', chart1: '#F68DB5', chart2: '#6A364E', chart3: '#F68DB5',
        hero: '#F68DB5', heroText: '#131119', heroMuted: '#4A1F33', heroAccent: '#131119'
      }
    },
    {
      id: 'focus', name: 'Focus',
      look: {
        fontBody: HELVETICA, fontDisplay: '"Barlow Condensed", "Arial Narrow", sans-serif', fontNumber: '"Barlow Condensed", "Arial Narrow", sans-serif', fontBrand: '"Barlow Condensed", "Arial Narrow", sans-serif',
        displaySize: 72, displayLine: 74, displayTracking: '-0.01em', headingTracking: '0',
        priceSize: 58, priceTracking: '0', tempSize: 132, tempWeight: 700, tempTracking: '-0.02em',
        labelCase: 'none', labelTracking: '0', labelWeight: 700, brandSize: 22, brandTracking: '0',
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', borderWidth: '2px 0 0', padX: 0, heroPadX: 32, gap: 32, motifSize: '290px 172px'
      },
      fonts: [['Barlow Condensed', 'barlow-condensed-700', 700, 'normal']].concat(ARIMO),
      motif: svg(290, 172, fan()),
      light: {
        bg: '#F4F1E7', surface: '#F4F1E7', text: '#173BE3', muted: '#4A5BB5', border: '#173BE3', accent: '#CF2A0A',
        success: '#0F7048', warning: '#8A5300', danger: '#CF2A0A', chart1: '#173BE3', chart2: '#A9B3DE', chart3: '#CF2A0A',
        hero: '#173BE3', heroText: '#F4F1E7', heroMuted: '#CBD1E6', heroAccent: '#F4F1E7', rule: '#CBD1E6', fanMark: '#FC401E'
      },
      dark: {
        bg: '#0D1C6B', surface: '#0D1C6B', text: '#F4F1E7', muted: '#B3BDEB', border: '#6D84E3', accent: '#FF8E75',
        success: '#86E0B0', warning: '#FFC76B', danger: '#FF8E75', chart1: '#F4F1E7', chart2: '#6D84E3', chart3: '#FF8E75',
        hero: '#F4F1E7', heroText: '#173BE3', heroMuted: '#4A5BB5', heroAccent: '#CF2A0A', rule: '#31429A', fanMark: '#FC401E'
      }
    },
    {
      id: 'front', name: 'Front page',
      look: {
        fontBody: 'Tinos, "Times New Roman", Times, serif', fontDisplay: 'Tinos, "Times New Roman", Times, serif', fontNumber: 'Tinos, "Times New Roman", Times, serif',
        fontBrand: 'UnifrakturMaguntia, "Times New Roman", serif', fontTime: '"Permanent Marker", "Marker Felt", cursive', timeWeight: 400,
        displaySize: 60, displayLine: 64, displayTracking: '-0.02em', headingTracking: '0',
        priceSize: 52, tempSize: 116, tempTracking: '-0.04em', medium: 700,
        labelTracking: '0.08em', labelWeight: 700, captionSize: 14, brandSize: 27, brandWeight: 400, brandTracking: '0',
        radius: '0', radiusSmall: '0', radiusField: '0', radiusPill: '0', borderWidth: '4px 0 0', borderStyle: 'double', padX: 0, heroPadX: 0, gap: 32, motifSize: '330px 150px'
      },
      fonts: [['Tinos', 'tinos-400', 400, 'normal', { ext: 1 }], ['Tinos', 'tinos-700', 700, 'normal', { ext: 1 }], ['UnifrakturMaguntia', 'unifraktur-400', 400, 'normal'], ['Permanent Marker', 'permanent-marker-400', 400, 'normal']],
      // Somebody took a marker to the paper.
      motif: svg(330, 150, '<g fill="none" stroke="{heroAccent}" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="11" d="M14 104C40 40 74 26 76 52S44 126 70 112s44-84 62-72-26 76-2 66 46-78 64-64-24 70 0 62 44-56 58-46-14 44 6 42 34-20 44-34"/><path stroke-width="8" d="M40 138c84-10 170-12 262-6"/></g>'),
      light: {
        bg: '#EEEDE7', surface: '#EEEDE7', text: '#1B1918', muted: '#5B5853', border: '#1B1918', accent: '#C4210C',
        success: '#22673C', warning: '#7D5200', danger: '#C4210C', chart1: '#1B1918', chart2: '#A8A59D', chart3: '#C4210C',
        rule: '#A8A59D'
      },
      dark: {
        bg: '#161617', surface: '#161617', text: '#EBE7DC', muted: '#A8A49A', border: '#EBE7DC', accent: '#FFEFAB',
        success: '#9BD3A2', warning: '#F0C36A', danger: '#FF9A86', chart1: '#EBE7DC', chart2: '#5A5955', chart3: '#FFEFAB',
        rule: '#5A5955'
      }
    }
  ];
})();
