const ECC_M_PER_BLOCK = [
  0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26,
];

const ECC_M_BLOCKS = [
  0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16,
];

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(() => {
  let value = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = value;
    LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMul(left: number, right: number): number {
  if (left === 0 || right === 0) return 0;
  return EXP[LOG[left] + LOG[right]];
}

function generatorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function reedSolomon(data: number[], degree: number): number[] {
  const generator = generatorPoly(degree);
  const remainder = data.concat(new Array<number>(degree).fill(0));
  for (let i = 0; i < data.length; i += 1) {
    const factor = remainder[i];
    if (factor === 0) continue;
    for (let j = 0; j < generator.length; j += 1) {
      remainder[i + j] ^= gfMul(generator[j], factor);
    }
  }
  return remainder.slice(data.length);
}

function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const positions = [6];
  for (let pos = size - 7; positions.length < count; pos -= step) {
    positions.splice(1, 0, pos);
  }
  return positions;
}

function bit(value: number, index: number): boolean {
  return ((value >>> index) & 1) !== 0;
}

function maskAt(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function penalty(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;

  const scoreLine = (line: boolean[]) => {
    let runColor = line[0];
    let runLength = 1;
    for (let i = 1; i < line.length; i += 1) {
      if (line[i] === runColor) {
        runLength += 1;
        if (runLength === 5) score += 3;
        else if (runLength > 5) score += 1;
      } else {
        runColor = line[i];
        runLength = 1;
      }
    }
    for (let i = 0; i <= line.length - 7; i += 1) {
      const pattern =
        line[i] &&
        !line[i + 1] &&
        line[i + 2] &&
        line[i + 3] &&
        line[i + 4] &&
        !line[i + 5] &&
        line[i + 6];
      if (!pattern) continue;
      const before = i >= 4 && !line[i - 1] && !line[i - 2] && !line[i - 3] && !line[i - 4];
      const after =
        i + 10 < line.length && !line[i + 7] && !line[i + 8] && !line[i + 9] && !line[i + 10];
      if (before || after || i < 4 || i + 10 >= line.length) score += 40;
    }
  };

  for (let y = 0; y < size; y += 1) scoreLine(modules[y]);
  for (let x = 0; x < size; x += 1) scoreLine(modules.map((row) => row[x]));

  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const color = modules[y][x];
      if (color === modules[y][x + 1] && color === modules[y + 1][x] && color === modules[y + 1][x + 1]) {
        score += 3;
      }
    }
  }

  let dark = 0;
  for (const row of modules) {
    for (const cell of row) if (cell) dark += 1;
  }
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

function chooseVersion(byteLength: number): number {
  for (let version = 1; version <= 20; version += 1) {
    const total = Math.floor(rawDataModules(version) / 8);
    const dataCodewords = total - ECC_M_PER_BLOCK[version] * ECC_M_BLOCKS[version];
    const countBits = version <= 9 ? 8 : 16;
    const needed = 4 + countBits + byteLength * 8;
    if (needed <= dataCodewords * 8) return version;
  }
  throw new Error("QR payload is too long");
}

function encodeData(bytes: Uint8Array, version: number): number[] {
  const total = Math.floor(rawDataModules(version) / 8);
  const dataCodewords = total - ECC_M_PER_BLOCK[version] * ECC_M_BLOCKS[version];
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, version <= 9 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  const capacity = dataCodewords * 8;
  const terminator = Math.min(4, capacity - bits.length);
  for (let i = 0; i < terminator; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j += 1) value = (value << 1) | bits[i + j];
    data.push(value);
  }
  let pad = 0xec;
  while (data.length < dataCodewords) {
    data.push(pad);
    pad = pad === 0xec ? 0x11 : 0xec;
  }
  return data;
}

function interleave(data: number[], version: number): number[] {
  const blocks = ECC_M_BLOCKS[version];
  const eccPerBlock = ECC_M_PER_BLOCK[version];
  const shortLength = Math.floor(data.length / blocks);
  const longBlocks = data.length % blocks;
  const shortBlocks = blocks - longBlocks;
  const groups: { data: number[]; ecc: number[] }[] = [];
  let offset = 0;
  for (let i = 0; i < blocks; i += 1) {
    const length = shortLength + (i >= shortBlocks ? 1 : 0);
    const block = data.slice(offset, offset + length);
    offset += length;
    groups.push({ data: block, ecc: reedSolomon(block, eccPerBlock) });
  }
  const result: number[] = [];
  const maxData = shortLength + (longBlocks > 0 ? 1 : 0);
  for (let i = 0; i < maxData; i += 1) {
    for (const group of groups) {
      if (i < group.data.length) result.push(group.data[i]);
    }
  }
  for (let i = 0; i < eccPerBlock; i += 1) {
    for (const group of groups) result.push(group.ecc[i]);
  }
  return result;
}

function emptyGrid(size: number): boolean[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => false));
}

function drawFinder(modules: boolean[][], reserved: boolean[][], originX: number, originY: number) {
  const size = modules.length;
  for (let y = -1; y <= 7; y += 1) {
    for (let x = -1; x <= 7; x += 1) {
      const xx = originX + x;
      const yy = originY + y;
      if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
      reserved[yy][xx] = true;
      const inPattern = x >= 0 && x <= 6 && y >= 0 && y <= 6;
      const edge = x === 0 || x === 6 || y === 0 || y === 6;
      const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      modules[yy][xx] = inPattern && (edge || center);
    }
  }
}

function drawAlignment(modules: boolean[][], reserved: boolean[][], centerX: number, centerY: number) {
  for (let y = -2; y <= 2; y += 1) {
    for (let x = -2; x <= 2; x += 1) {
      reserved[centerY + y][centerX + x] = true;
      modules[centerY + y][centerX + x] = Math.max(Math.abs(x), Math.abs(y)) !== 1;
    }
  }
}

function reserveFormat(reserved: boolean[][], size: number) {
  for (let i = 0; i < 9; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }
  reserved[size - 8][8] = true;
}

function reserveVersion(reserved: boolean[][], size: number, version: number) {
  if (version < 7) return;
  for (let i = 0; i < 18; i += 1) {
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    reserved[b][a] = true;
    reserved[a][b] = true;
  }
}

function drawFormat(modules: boolean[][], mask: number) {
  const data = mask;
  let remainder = data;
  for (let i = 0; i < 10; i += 1) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  const bits = ((data << 10) | remainder) ^ 0x5412;
  const size = modules.length;
  const set = (x: number, y: number, index: number) => {
    modules[y][x] = bit(bits, index);
  };
  for (let i = 0; i <= 5; i += 1) set(8, i, i);
  set(8, 7, 6);
  set(8, 8, 7);
  set(7, 8, 8);
  for (let i = 9; i < 15; i += 1) set(14 - i, 8, i);
  for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, i);
  for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, i);
  modules[size - 8][8] = true;
}

function drawVersion(modules: boolean[][], version: number) {
  if (version < 7) return;
  let remainder = version;
  for (let i = 0; i < 12; i += 1) remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
  const bits = (version << 12) | remainder;
  const size = modules.length;
  for (let i = 0; i < 18; i += 1) {
    const dark = bit(bits, i);
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    modules[b][a] = dark;
    modules[a][b] = dark;
  }
}

function placeData(modules: boolean[][], reserved: boolean[][], codewords: number[], version: number) {
  const size = modules.length;
  const bits: number[] = [];
  for (const codeword of codewords) {
    for (let i = 7; i >= 0; i -= 1) bits.push((codeword >>> i) & 1);
  }
  const remainderBits = rawDataModules(version) - codewords.length * 8;
  for (let i = 0; i < remainderBits; i += 1) bits.push(0);
  let index = 0;
  const dataMask = emptyGrid(size);
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vertical = 0; vertical < size; vertical += 1) {
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vertical : vertical;
        if (reserved[y][x]) continue;
        modules[y][x] = index < bits.length ? bits[index] === 1 : false;
        dataMask[y][x] = true;
        index += 1;
      }
    }
  }
  return dataMask;
}

function applyMask(modules: boolean[][], dataMask: boolean[][], mask: number) {
  const next = modules.map((row) => row.slice());
  for (let y = 0; y < next.length; y += 1) {
    for (let x = 0; x < next.length; x += 1) {
      if (dataMask[y][x] && maskAt(mask, y, x)) next[y][x] = !next[y][x];
    }
  }
  return next;
}

export function qrModules(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const modules = emptyGrid(size);
  const reserved = emptyGrid(size);

  drawFinder(modules, reserved, 0, 0);
  drawFinder(modules, reserved, size - 7, 0);
  drawFinder(modules, reserved, 0, size - 7);

  const positions = alignmentPositions(version);
  for (const y of positions) {
    for (const x of positions) {
      const overlapsFinder =
        (x === 6 && y === 6) || (x === 6 && y === size - 7) || (x === size - 7 && y === 6);
      if (!overlapsFinder) drawAlignment(modules, reserved, x, y);
    }
  }

  for (let i = 0; i < size; i += 1) {
    if (!reserved[i][6]) {
      reserved[i][6] = true;
      modules[i][6] = i % 2 === 0;
    }
    if (!reserved[6][i]) {
      reserved[6][i] = true;
      modules[6][i] = i % 2 === 0;
    }
  }

  reserveFormat(reserved, size);
  reserveVersion(reserved, size, version);
  reserved[size - 8][8] = true;
  modules[size - 8][8] = true;

  const dataMask = placeData(modules, reserved, interleave(encodeData(bytes, version), version), version);
  drawVersion(modules, version);

  let best = applyMask(modules, dataMask, 0);
  drawFormat(best, 0);
  let bestScore = penalty(best);
  for (let mask = 1; mask < 8; mask += 1) {
    const candidate = applyMask(modules, dataMask, mask);
    drawFormat(candidate, mask);
    drawVersion(candidate, version);
    const score = penalty(candidate);
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  drawVersion(best, version);
  return best;
}

export function qrPath(modules: boolean[][], quiet = 4): { dim: number; d: string } {
  const dim = modules.length + quiet * 2;
  let d = "";
  for (let y = 0; y < modules.length; y += 1) {
    for (let x = 0; x < modules[y].length; x += 1) {
      if (modules[y][x]) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  return { dim, d };
}
