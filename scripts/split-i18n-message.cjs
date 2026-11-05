const { Buffer } = require('node:buffer');

const byteLength = text => Buffer.byteLength(text, 'utf8');
// 유니코드 문자와 치환 변수는 중간에서 자르지 않습니다.
const units = text => text.match(/\{\w+\}|[\s\S]/gu) ?? [];

function splitAtLimit(text, limit) {
  const parts = [];
  let current = '';
  let size = 0;
  for (const unit of units(text)) {
    const bytes = byteLength(unit);
    if (bytes > limit) throw new Error('A single character or placeholder exceeds the message byte limit');
    if (size + bytes > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += unit;
    size += bytes;
  }
  if (current) parts.push(current);
  return parts;
}

function bisect(text) {
  const tokens = units(text);
  const candidates = [];
  for (let index = 1; index < tokens.length; index++) {
    const left = tokens.slice(0, index).join('');
    const right = tokens.slice(index).join('');
    if (!left.trim() || !right.trim()) continue;
    candidates.push({ left, right, boundary: /\s$/.test(left) || /^\s/.test(right), distance: Math.abs(byteLength(left) - byteLength(right)) });
  }
  candidates.sort((a, b) => Number(b.boundary) - Number(a.boundary) || a.distance - b.distance);
  return candidates[0];
}

function expand(parts, count) {
  const result = [...parts];
  while (result.length < count) {
    const candidates = result.map((text, index) => ({ index, bytes: byteLength(text), halves: bisect(text) }))
      .filter(part => part.halves).sort((a, b) => b.bytes - a.bytes);
    const selected = candidates[0];
    if (!selected) throw new Error('Cannot create the same number of nonempty parts for KO and EN');
    result.splice(selected.index, 1, selected.halves.left, selected.halves.right);
  }
  return result;
}

function splitMessagePair(message, limit = 200) {
  const original = { KO: message.KO, EN: message.EN };
  const chunks = { KO: splitAtLimit(original.KO, limit), EN: splitAtLimit(original.EN, limit) };
  const count = Math.max(chunks.KO.length, chunks.EN.length);
  const result = { KO: expand(chunks.KO, count), EN: expand(chunks.EN, count) };
  for (const language of ['KO', 'EN']) {
    if (result[language].join('') !== original[language] || result[language].some(part => !part.trim() || byteLength(part) > limit)) {
      throw new Error(`Invalid ${language} message split: ${message.MSG_ID ?? ''}`);
    }
  }
  return result;
}

module.exports = { splitMessagePair };
