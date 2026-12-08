// Generates every app image from the Onset curve: speech starting gently.
//   RESVG_PATH=<folder with @resvg/resvg-js> node make-icons.js
const fs = require("fs");
const path = require("path");
const { Resvg } = require(process.env.RESVG_PATH || "@resvg/resvg-js");

const ACCENT = "#0E6E7E";
const ACCENT_DARK = "#5FBCCB";
const PAPER = "#F5F3EE";

// The curve is drawn on a 52 by 24 grid, the same path as Welcome in the app.
const curve = (width, color) => {
  const scale = (1024 * width) / 48;
  return `<g transform="translate(512 512) scale(${scale}) translate(-26 -12)"><path d="M2 21C18 21 20 20 26 13S38 4 50 3" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/></g>`;
};

const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ""}${body}</svg>`;

const files = {
  "icon.png": [svg(curve(0.66, PAPER), ACCENT), 1024],
  "splash-icon.png": [svg(curve(0.5, ACCENT)), 1024],
  "splash-icon-dark.png": [svg(curve(0.5, ACCENT_DARK)), 1024],
  "favicon.png": [svg(curve(0.7, PAPER), ACCENT), 64],
};

const out = path.join(__dirname, "..");
for (const [name, [s, size]] of Object.entries(files)) {
  const png = new Resvg(s, { fitTo: { mode: "width", value: size }, background: "rgba(0,0,0,0)" }).render().asPng();
  fs.writeFileSync(path.join(out, name), png);
  console.log("wrote", name);
}
