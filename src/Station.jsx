import React, { useEffect, useRef } from 'react'
import { seeded } from '../shared/drills.mjs'

// A fixed, low-resolution canvas keeps the ridgelines and lattice pixel-aligned
// at every screen size. The same landscape appears on the course and home views.
function paint(ctx) {
  const random = seeded('highlands')
  const xMax = 640
  const rect = (x, y, w, h, colour) => {
    ctx.fillStyle = colour
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function line(x, y, u, v, colour) {
    const steps = Math.max(Math.abs(u - x), Math.abs(v - y))
    for (let i = 0; i <= steps; i++) rect(x + ((u - x) * i) / steps, y + ((v - y) * i) / steps, 1, 1, colour)
  }
  function sun(x, y, r, colour) {
    for (let i = -r; i <= r; i++) {
      const width = Math.round(Math.sqrt(r * r - i * i))
      rect(x - width, y + i, 2 * width + 1, 1, colour)
    }
  }
  const sky = ctx.createLinearGradient(0, 0, 0, 131)
  for (const [point, colour] of [
    [0, '#102637'],
    [0.34, '#285465'],
    [0.61, '#69918b'],
    [0.8, '#ecaf76'],
    [1, '#ffce80']
  ])
    sky.addColorStop(point, colour)
  rect(0, 0, xMax, 190, sky)
  const haze = ctx.createRadialGradient(431, 104, 4, 431, 104, 125)
  haze.addColorStop(0, '#ffb055cd')
  haze.addColorStop(1, '#ffb05500')
  rect(0, 0, xMax, 190, haze)
  for (let i = 0; i < 130; i++) {
    const x = random() * 640,
      y = random() * 78
    if (i % 16 === 0) {
      rect(x - 1, y, 3, 1, '#c6ffec90')
      rect(x, y - 1, 1, 3, '#c6ffec90')
    }
    rect(x, y, 1, 1, i % 3 ? '#bdece780' : '#fff4cf')
  }
  sun(431, 103, 22, '#ffdc8830')
  sun(431, 103, 17, '#fff2ae')
  for (const [x, y, width] of [
    [280, 52, 94],
    [412, 68, 36],
    [530, 52, 80],
    [613, 42, 52],
    [298, 75, 89],
    [552, 74, 94],
    [338, 95, 75],
    [428, 106, 40],
    [502, 95, 50]
  ]) {
    for (let i = 0; i < 16; i++) {
      const dy = Math.round(random() * 8)
      const dx = random() * width * 0.87
      rect(x + dx, y + dy, random() * width * 0.46 + 3, 1 + random() * 2, dy > 6 ? '#ffcf8545' : '#172e3e30')
    }
  }
  function pine(x, base, h, shade, light) {
    rect(x, base - h, 1, h, shade)
    for (let y = 2; y < h * 0.94; y++) {
      const span = Math.max(1, (y * 0.19 + 1) * (0.5 + random() * 0.55))
      rect(x - span, base - h + y, 2 * span + 1, 1, shade)
      if (light && random() > 0.45) rect(x - span, base - h + y, span * random() + 1, 1, light)
    }
  }
  function ridge(points, shade, light, trees = 0) {
    let index = 1,
      noise = 0
    for (let x = 0; x < xMax; x++) {
      if (x > points[index][0]) index++
      const [left, a] = points[index - 1],
        [right, b] = points[index]
      noise = 0.82 * noise + (random() - 0.5) * 2
      const y = Math.round(a + ((b - a) * (x - left)) / (right - left) + noise)
      rect(x, y, 1, 190 - y, shade)
      if (light && b < a) {
        const len = random() * 7 + (x % 7 === 0 ? 7 : 0)
        line(x, y, x - len, y + Math.floor(len * 1.5), light)
      }
      if (trees && random() < 0.44) pine(x, y + 3, 4 + random() * trees, shade)
    }
  }
  ridge(
    [
      [0, 92],
      [242, 89],
      [294, 107],
      [348, 79],
      [358, 88],
      [371, 85],
      [394, 104],
      [405, 101],
      [426, 114],
      [466, 99],
      [488, 84],
      [507, 104],
      [537, 89],
      [578, 70],
      [594, 86],
      [640, 72]
    ],
    '#52646a',
    '#81817a'
  )
  ridge(
    [
      [0, 112],
      [235, 87],
      [320, 109],
      [344, 103],
      [379, 111],
      [417, 129],
      [458, 117],
      [487, 109],
      [529, 119],
      [566, 97],
      [640, 84]
    ],
    '#2c5059',
    '#456365',
    3
  )
  ridge(
    [
      [0, 97],
      [294, 108],
      [346, 131],
      [397, 143],
      [463, 126],
      [502, 139],
      [590, 112],
      [640, 107]
    ],
    '#1b3b44',
    null,
    9
  )
  for (let i = 0; i < 56; i++) rect(330 + random() * 160, 139 + random() * 9, random() * 2, 1, '#ffcf8085')
  ridge(
    [
      [0, 92],
      [270, 113],
      [324, 140],
      [401, 160],
      [456, 152],
      [493, 138],
      [554, 136],
      [640, 141]
    ],
    '#102b33',
    null,
    14
  )
  const iron = '#0c1d29'
  // Radio mast with tapering cross-braces and guy wires.
  const cx = 508
  for (const [side, x] of [
    [-1, 434],
    [1, 582]
  ]) {
    line(cx, 36, x, 146, '#13232cb0')
    line(cx + side * 5, 77, cx + side * 58, 143, '#13232cb0')
    for (let i = 0; i < 9; i++) {
      const width = i + 1,
        y = 24 + i * 12
      rect(cx + side * width - 1, y, 2, 13, iron)
      line(cx + side * width, y, cx - side * (width + 1), y + 12, iron)
      rect(cx - width, y, width * 2 + 1, 1, iron)
    }
  }
  for (const y of [35, 61, 98]) {
    rect(cx - 10, y, 21, 2, iron)
    rect(cx - 9, y - 5, 1, 6, iron)
    rect(cx + 8, y - 6, 1, 6, iron)
    rect(cx - 2, y - 1, 4, 2, '#fc9c55')
  }
  rect(cx, 10, 1, 23, iron)
  sun(cx, 12, 5, '#ff734021')
  sun(cx, 12, 2, '#ff603a')
  rect(cx, 11, 1, 2, '#fff3ab')
  for (const x of [458, 474, 552, 571, 588, 600]) pine(x, 149, 16 + random() * 42, iron, '#244049')
  ridge(
    [
      [0, 130],
      [285, 138],
      [384, 176],
      [434, 161],
      [466, 157],
      [502, 130],
      [548, 131],
      [572, 143],
      [640, 136]
    ],
    '#091c24'
  )
  // Lit radio hut.
  rect(521, 117, 35, 17, '#14222a')
  for (let i = 0; i <= 10; i++) rect(530 - i, 106 + i, 18 + 2 * i, 2, '#0a1821')
  for (let i = 0; i < 10; i++) rect(530 - i, 108 + i, 2 * i + 1, 1, '#43302a')
  rect(520, 117, 19, 15, '#382c28')
  rect(524, 118, 6, 14, iron)
  rect(532, 119, 4, 5, '#f69e43')
  for (const x of [541, 549]) {
    rect(x, 119, 6, 5, '#ffc061')
    rect(x + 3, 119, 1, 5, '#633a29')
  }
  rect(525, 117, 4, 1, '#ffe084')
  rect(545, 102, 4, 9, '#0e1d25')
  for (let i = 0; i < 10; i++)
    rect(517 + random() * 9 - i * 3, 133 + i * 1.6, random() * 7 + 1, 1, '#b67c4959')
  for (let i = 0; i < 90; i++) {
    const x = random() * 640
    pine(x, 195, 12 + Math.abs(x - 456) * 0.27 * random(), '#08181e', '#163037')
  }
  for (const [x, h] of [
    [562, 50],
    [576, 73],
    [593, 58],
    [609, 107],
    [627, 88],
    [637, 140],
    [367, 48],
    [347, 67],
    [310, 95]
  ])
    pine(x, 194, h, '#07171c', '#132b30')
}

export function Station() {
  const ref = useRef()
  useEffect(() => {
    paint(ref.current.getContext('2d'))
  }, [])
  return <canvas className="station" width="640" height="190" ref={ref} aria-hidden="true" />
}
