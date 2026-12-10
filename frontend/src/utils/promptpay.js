/**
 * Pure-JS Thai PromptPay (EMVCo) payload generator + QR Code matrix renderer (Versions 1-6, ECC-L).
 * Zero external dependencies so it works completely offline and renders crisp inline SVG.
 */

function crc16Ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag, value) {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

/**
 * Format a Thai PromptPay target (10-digit mobile or 13-digit National/Tax ID) into EMVCo QR payload.
 */
export function buildPromptPayPayload(target, amount) {
  const digits = String(target || '').replace(/[^0-9]/g, '');
  if (!digits) return '';

  let subTag = '01';
  let formatted = digits;
  if (digits.length === 13) {
    subTag = '02';
    formatted = digits;
  } else if (digits.length === 15) {
    subTag = '03';
    formatted = digits;
  } else {
    subTag = '01';
    const noZero = digits.startsWith('0') ? digits.slice(1) : digits;
    formatted = (`0066${noZero}`).slice(-13).padStart(13, '0');
  }

  const merchantInfo = tlv('00', 'A000000677010111') + tlv(subTag, formatted);
  const parts = [
    tlv('00', '01'),
    tlv('01', amount && Number(amount) > 0 ? '12' : '11'),
    tlv('29', merchantInfo),
    tlv('58', 'TH'),
    tlv('53', '764'),
  ];
  if (amount && Number(amount) > 0) {
    parts.push(tlv('54', Number(amount).toFixed(2)));
  }
  const body = `${parts.join('')}6304`;
  return body + crc16Ccitt(body);
}

// ---------------- Minimal ISO/IEC 18004 QR Code (ECC-L, Byte mode, Versions 1-6) ----------------
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}
const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGenerator(ecLen);
  const res = new Array(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res.shift();
    res.push(0);
    for (let j = 0; j < ecLen; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

// [version, size, dataCodewords, ecPerBlock, blocks, alignmentCenters]
const VERSIONS = [
  null,
  { v: 1, size: 21, dataCW: 19, ecCW: 7, blocks: 1, align: [] },
  { v: 2, size: 25, dataCW: 34, ecCW: 10, blocks: 1, align: [6, 18] },
  { v: 3, size: 29, dataCW: 55, ecCW: 15, blocks: 1, align: [6, 22] },
  { v: 4, size: 33, dataCW: 80, ecCW: 20, blocks: 1, align: [6, 26] },
  { v: 5, size: 37, dataCW: 108, ecCW: 26, blocks: 1, align: [6, 30] },
  { v: 6, size: 41, dataCW: 136, ecCW: 18, blocks: 2, align: [6, 34] },
];

export function encodeQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = VERSIONS.slice(1).find((s) => bytes.length + 2 <= s.dataCW);
  if (!spec) return null;

  // 1. Build data bit stream (Byte mode 0100 + 8-bit length + bytes + terminator + pad)
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const totalDataBits = spec.dataCW * 8;
  for (let i = 0; i < 4 && bits.length < totalDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < totalDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataCW = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    dataCW.push(val);
  }

  // 2. Reed-Solomon ECC & interleave
  const blockSize = Math.floor(spec.dataCW / spec.blocks);
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCW.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecCW));
  }
  const finalCW = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCW.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecCW; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCW.push(ecBlocks[b][i]);
  }

  // 3. Matrix setup
  const n = spec.size;
  const grid = Array.from({ length: n }, () => new Array(n).fill(false));
  const reserved = Array.from({ length: n }, () => new Array(n).fill(false));

  const setMod = (r, c, val, isFunc = true) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    grid[r][c] = !!val;
    if (isFunc) reserved[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setMod(r, c, dark, true);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setMod(6, i, i % 2 === 0, true);
    setMod(i, 6, i % 2 === 0, true);
  }

  // Alignment patterns
  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setMod(r + dr, c + dc, dark, true);
        }
      }
    }
  }

  // Dark module & reserve format info areas
  setMod(n - 8, 8, true, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = n - 8; i < n; i++) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }

  // 4. Place data bits with mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = finalCW.length * 8;
  let upward = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (finalCW[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) bit ^= 1;
        grid[r][c] = bit === 1;
      }
    }
    upward = !upward;
  }

  // 5. Write format info for ECC-L (01) + Mask 0 (000) -> 15-bit format word 0x77C4
  const fmt = 0x77c4;
  const fmtBit = (i) => ((fmt >> (14 - i)) & 1) === 1;
  const coords1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coords2 = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i++) {
    grid[coords1[i][0]][coords1[i][1]] = fmtBit(i);
    grid[coords2[i][0]][coords2[i][1]] = fmtBit(i);
  }

  return grid;
}
