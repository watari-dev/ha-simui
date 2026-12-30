import url from '../assets/HostGrotesk.woff2?inline';

/**
 * Load the typeface once per page. A `@font-face` rule is ignored inside a shadow tree,
 * which is where Home Assistant puts the panel, so it is registered on the document.
 */
export function loadFont(): void {
  if (typeof FontFace === 'undefined') return;
  for (const f of document.fonts) if (f.family.replace(/"/g, '') === 'simUI Grotesk') return;
  document.fonts.add(new FontFace('simUI Grotesk', `url(${url})`, { weight: '300 800', display: 'swap' }));
}
