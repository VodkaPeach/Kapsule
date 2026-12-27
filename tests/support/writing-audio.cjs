'use strict';
// Local PCM test signal. No microphone, speech, network or recorded content.
function fixture(seconds = 5.8, name = 'radio-1.wav', seed = 583) {
  const rate = 8000,
    n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(2 * n, 40);
  for (let i = 0; i < n; i++) {
    seed = (seed * 48271) % 2147483647;
    b.writeInt16LE(Math.round((seed / 2147483647 - 0.5) * 60), 44 + i * 2);
  }
  return { name, mimeType: 'audio/wav', buffer: b };
}
module.exports = { fixture };
