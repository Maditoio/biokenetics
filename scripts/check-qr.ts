import { writeFileSync } from "fs";
import { qrModules } from "../src/lib/qr";

const modules = qrModules(
  "otpauth://totp/Practice%20records:olivia.t@example.org?secret=JBSWY3DPEHPK3PXP&issuer=Practice%20records",
);
const size = modules.length;
const scale = 8;
const quiet = 4;
const dim = (size + quiet * 2) * scale;
const header = Buffer.from(`P6\n${dim} ${dim}\n255\n`);
const buf = Buffer.alloc(dim * dim * 3);
for (let y = 0; y < dim; y += 1) {
  for (let x = 0; x < dim; x += 1) {
    const mx = Math.floor(x / scale) - quiet;
    const my = Math.floor(y / scale) - quiet;
    const dark = mx >= 0 && my >= 0 && mx < size && my < size && modules[my][mx];
    const i = (y * dim + x) * 3;
    const v = dark ? 0 : 255;
    buf[i] = v;
    buf[i + 1] = v;
    buf[i + 2] = v;
  }
}
writeFileSync("/tmp/mfa-qr.ppm", Buffer.concat([header, buf]));
console.log(JSON.stringify({ size, finder: modules[0].slice(0, 7) }));
