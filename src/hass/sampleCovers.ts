// Album covers for the sample home, drawn here: no real artwork, and nothing to fetch.

const cover = (inside: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480" viewBox="0 0 480 480">${inside}</svg>`)}`;

export const COVERS = {
  night: cover(`<defs><linearGradient id="a" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#26295c"/><stop offset=".55" stop-color="#8c3f78"/><stop offset="1" stop-color="#e58a66"/></linearGradient></defs>
<rect width="480" height="480" fill="url(#a)"/><circle cx="306" cy="220" r="104" fill="#ffd9a0"/><path d="M0 400 120 232 208 330 300 236 480 400V480H0z" fill="#171a38"/><path d="M0 436 90 372 200 430 330 360 480 440V480H0z" fill="#0f1128"/>`),
  red: cover(`<rect width="480" height="480" fill="#7c2420"/><circle cx="240" cy="240" r="190" fill="#a83a2b"/><circle cx="240" cy="240" r="128" fill="#cf5f38"/><circle cx="240" cy="240" r="66" fill="#eda35a"/>`),
};
