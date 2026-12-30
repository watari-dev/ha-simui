// Cameras for the sample home. There is no connection to fetch a picture from, so each one
// brings a small drawing of its own.

interface Scene { sky: [string, string]; ground: string; path: string; lamp: string; tree: string; shift: number }

/** A house at the end of a path, drawn with a few shapes. */
function scene({ sky, ground, path, lamp, tree, shift }: Scene): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ground}"/><stop offset="1" stop-color="${ground}" stop-opacity=".72"/></linearGradient>
<radialGradient id="l"><stop offset="0" stop-color="${lamp}" stop-opacity=".55"/><stop offset="1" stop-color="${lamp}" stop-opacity="0"/></radialGradient></defs>
<rect width="1280" height="720" fill="url(#s)"/>
<path d="M0 ${392 + shift / 8} Q 340 ${330 - shift / 6} 700 380 T 1280 360 V720 H0z" fill="${tree}" opacity=".55"/>
<g transform="translate(${shift} 0)"><path d="M700 250 860 160 1020 250z" fill="#2b3036"/><rect x="722" y="250" width="276" height="190" fill="#4b525a"/>
<rect x="826" y="318" width="62" height="122" rx="3" fill="${lamp}"/><rect x="752" y="292" width="48" height="52" rx="3" fill="${lamp}" opacity=".7"/><rect x="920" y="292" width="48" height="52" rx="3" fill="#20242a"/>
<circle cx="857" cy="392" r="210" fill="url(#l)"/></g>
<path d="M0 470 Q 420 400 ${857 + shift} 438 T 1280 452 V720 H0z" fill="#1c2024"/><path d="M0 470 Q 420 400 ${857 + shift} 438 T 1280 452 V720 H0z" fill="url(#g)"/>
<path d="M${832 + shift} 438 h50 L 760 720 H 250z" fill="${path}"/>
<g fill="${tree}"><circle cx="150" cy="330" r="104"/><circle cx="246" cy="372" r="74"/><rect x="142" y="400" width="18" height="96"/></g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const SCENES = {
  dusk: scene({ sky: ['#5f7290', '#d9b7a0'], ground: '#5d6b58', path: '#8b8a85', lamp: '#f6cf8d', tree: '#3f4d45', shift: 0 }),
  day: scene({ sky: ['#7fa6c9', '#dbe5e6'], ground: '#7d9763', path: '#c3bba9', lamp: '#8d979f', tree: '#54744f', shift: -260 }),
  night: scene({ sky: ['#1c2430', '#3c4756'], ground: '#2f3a3c', path: '#59606a', lamp: '#f3c878', tree: '#1f2a2c', shift: 120 }),
};
