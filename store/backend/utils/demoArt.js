// Original placeholder illustrations for demo data. Replace with real photography through the admin panel.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/demo');
const S = {
  headphones: (c, d) => `<path d="M230 470V390a170 170 0 0 1 340 0v80" fill="none" stroke="${d}" stroke-width="34" stroke-linecap="round"/><rect x="190" y="430" width="100" height="170" rx="46" fill="${c}"/><rect x="510" y="430" width="100" height="170" rx="46" fill="${c}"/>`,
  phone: (c, d) => `<rect x="272" y="170" width="256" height="520" rx="42" fill="${d}"/><rect x="288" y="186" width="224" height="488" rx="30" fill="${c}"/><rect x="360" y="202" width="80" height="20" rx="10" fill="${d}"/>`,
  watch: (c, d) => `<rect x="335" y="150" width="130" height="540" rx="40" fill="${d}"/><circle cx="400" cy="420" r="150" fill="${c}"/><circle cx="400" cy="420" r="122" fill="#f7f7f4"/><path d="M400 340v80l58 38" stroke="${d}" stroke-width="14" fill="none" stroke-linecap="round"/>`,
  shoe: (c, d) => `<path d="M150 520c0-70 20-130 60-150 30 50 90 60 150 20l130 90c50 30 170 20 170 100v20H150z" fill="${c}"/><rect x="146" y="590" width="518" height="46" rx="22" fill="${d}"/><path d="M370 420l-40 50m90-14l-40 50m90-14l-40 50" stroke="#fff" stroke-width="12" stroke-linecap="round"/>`,
  tee: (c, d) => `<path d="M300 210l-170 95 55 130 70-30v265h290V405l70 30 55-130-170-95c-20 70-180 70-200 0z" fill="${c}"/><path d="M300 210c20 70 180 70 200 0" fill="none" stroke="${d}" stroke-width="12"/>`,
  dress: (c, d) => `<path d="M330 190h40q30 50 60 0h40l20 140-30 40 125 300H215l125-300-30-40z" fill="${c}"/><rect x="332" y="360" width="136" height="22" fill="${d}"/>`,
  bag: (c, d) => `<path d="M310 340v-50a90 90 0 0 1 180 0v50" fill="none" stroke="${d}" stroke-width="24"/><path d="M225 330h350l35 350H190z" fill="${c}"/><circle cx="310" cy="370" r="12" fill="${d}"/><circle cx="490" cy="370" r="12" fill="${d}"/>`,
  bottle: (c, d) => `<rect x="360" y="170" width="80" height="90" rx="10" fill="${d}"/><rect x="290" y="250" width="220" height="440" rx="60" fill="${c}"/><rect x="290" y="420" width="220" height="140" fill="#f7f7f4"/>`,
  lamp: (c, d) => `<path d="M290 220h220l70 200H220z" fill="${c}"/><rect x="388" y="420" width="24" height="240" fill="${d}"/><ellipse cx="400" cy="672" rx="130" ry="24" fill="${d}"/>`,
  pot: (c, d) => `<rect x="150" y="440" width="500" height="34" rx="17" fill="${d}"/><path d="M220 440h360v170a60 60 0 0 1-60 60H280a60 60 0 0 1-60-60z" fill="${c}"/><path d="M240 430c20-90 300-90 320 0z" fill="${c}"/><rect x="370" y="340" width="60" height="30" rx="12" fill="${d}"/>`,
  ball: (c, d) => `<circle cx="400" cy="440" r="210" fill="${c}"/><path d="M190 440h420M400 230v420M250 295c100 70 100 220 0 290M550 295c-100 70-100 220 0 290" fill="none" stroke="${d}" stroke-width="12"/>`,
  blocks: (c, d) => `<rect x="200" y="500" width="180" height="180" rx="14" fill="${c}"/><rect x="410" y="500" width="180" height="180" rx="14" fill="${d}"/><rect x="305" y="305" width="180" height="180" rx="14" fill="${c}" opacity=".75"/><circle cx="395" cy="230" r="58" fill="${d}"/>`,
  jar: (c, d) => `<rect x="300" y="220" width="200" height="70" rx="14" fill="${d}"/><rect x="250" y="285" width="300" height="400" rx="46" fill="${c}"/><rect x="290" y="410" width="220" height="150" rx="8" fill="#f7f7f4"/>`,
  car: (c, d) => `<path d="M180 540l55-140q10-26 40-26h250q30 0 40 26l55 140v90H180z" fill="${c}"/><path d="M270 420h260l35 100H235z" fill="#f7f7f4"/><circle cx="270" cy="630" r="55" fill="${d}"/><circle cx="530" cy="630" r="55" fill="${d}"/>`,
};
const PALETTES = [['#2c2d31', '#101114', '#e4e4df'], ['#4a32e6', '#1d1470', '#e5e3f2'], ['#8b929c', '#3b404a', '#e7e9ea'], ['#b7a58c', '#52463a', '#ebe7e0'], ['#2f6f68', '#143833', '#dfe9e6'], ['#a64b5f', '#4e1e2b', '#eee2e4']];
export function art(file, shape, p = 0, view = 0) {
  fs.mkdirSync(dir, { recursive: true });
  const [c, d, bg] = PALETTES[p % PALETTES.length];
  const t = ['', 'translate(400 440) rotate(-14) scale(.92) translate(-400 -440)', 'translate(400 440) scale(1.35) translate(-400 -430)'][view];
  fs.writeFileSync(path.join(dir, `${file}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><defs><radialGradient id="g" cx=".5" cy=".38" r=".75"><stop stop-color="#fbfbf9"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs><rect width="800" height="1000" fill="url(#g)"/><g transform="translate(0 60)"><ellipse cx="400" cy="715" rx="240" ry="22" fill="#000" opacity=".12"/><g transform="${t}">${(S[shape] || S.bag)(c, d)}</g></g></svg>`);
  return `/demo/${file}.svg`;
}
export function bannerArt(file, base, accent, shapeNames) {
  fs.mkdirSync(dir, { recursive: true });
  const items = shapeNames.map((s, i) => `<g transform="translate(${760 + i * 260} ${i % 2 ? 190 : 40}) scale(.62)">${S[s](i % 2 ? '#e9e8f5' : accent, '#0f1013')}</g>`).join('');
  fs.writeFileSync(path.join(dir, `${file}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice"><rect width="1600" height="700" fill="${base}"/><circle cx="1180" cy="330" r="330" fill="${accent}" opacity=".28"/>${items}</svg>`);
  return `/demo/${file}.svg`;
}
