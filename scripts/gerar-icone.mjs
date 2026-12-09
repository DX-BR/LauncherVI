// Gera build/icon.png (512x512): quadrado arredondado com um triângulo de "play".
// Provisório até existir uma arte oficial. Uso: node scripts/gerar-icone.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const N = 512
const px = Buffer.alloc(N * N * 4)

function dentroArredondado(x, y, margem, raio) {
  const min = margem,
    max = N - margem
  if (x < min || x > max || y < min || y > max) return false
  const cx = Math.min(Math.max(x, min + raio), max - raio)
  const cy = Math.min(Math.max(y, min + raio), max - raio)
  return (x - cx) ** 2 + (y - cy) ** 2 <= raio ** 2
}

function dentroTriangulo(x, y) {
  // triângulo apontando para a direita, levemente deslocado para centralizar visualmente
  const ax = 200,
    ay = 150,
    bx = 200,
    by = 362,
    cx = 372,
    cy = 256
  const s = (px1, py1, px2, py2) => (x - px2) * (py1 - py2) - (px1 - px2) * (y - py2)
  const d1 = s(ax, ay, bx, by),
    d2 = s(bx, by, cx, cy),
    d3 = s(cx, cy, ax, ay)
  const neg = d1 < 0 || d2 < 0 || d3 < 0,
    pos = d1 > 0 || d2 > 0 || d3 > 0
  return !(neg && pos)
}

const SS = 4 // supersampling para bordas suaves
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    let fundo = 0,
      tri = 0
    for (let sy = 0; sy < SS; sy++)
      for (let sx = 0; sx < SS; sx++) {
        const fx = x + (sx + 0.5) / SS,
          fy = y + (sy + 0.5) / SS
        if (dentroArredondado(fx, fy, 16, 96)) {
          fundo++
          if (dentroTriangulo(fx, fy)) tri++
        }
      }
    const a = fundo / (SS * SS),
      t = fundo ? tri / fundo : 0
    // gradiente diagonal roxo → azul
    const g = (x + y) / (2 * N)
    const r0 = 124 + (59 - 124) * g,
      g0 = 77 + (130 - 77) * g,
      b0 = 255 + (246 - 255) * g
    const i = (y * N + x) * 4
    px[i] = Math.round(r0 + (255 - r0) * t)
    px[i + 1] = Math.round(g0 + (255 - g0) * t)
    px[i + 2] = Math.round(b0 + (255 - b0) * t)
    px[i + 3] = Math.round(a * 255)
  }
}

const crcTab = new Int32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
const crc = (buf) => {
  let c = -1
  for (const b of buf) c = crcTab[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}
const chunk = (tipo, dados) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(dados.length)
  const td = Buffer.concat([Buffer.from(tipo), dados])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(N, 0)
ihdr.writeUInt32BE(N, 4)
ihdr[8] = 8
ihdr[9] = 6
const linhas = Buffer.alloc(N * (N * 4 + 1))
for (let y = 0; y < N; y++) px.copy(linhas, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4)
writeFileSync(
  'build/icon.png',
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(linhas, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
)
console.log('build/icon.png gerado')
