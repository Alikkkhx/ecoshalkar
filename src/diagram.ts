import type { Point } from './model'

export const diagramRoads = [
  [[0, 258], [70, 253], [98, 244], [82, 222], [86, 191], [108, 164], [140, 151], [187, 143], [221, 157], [238, 193], [248, 237], [236, 285]],
  [[98, 244], [92, 274], [123, 304], [179, 327], [215, 310], [236, 285], [276, 269], [315, 237], [359, 226], [434, 233], [495, 201], [556, 191], [617, 154], [720, 113]],
  [[238, 193], [281, 168], [317, 154], [378, 154], [438, 168], [519, 151], [573, 143], [617, 154]],
  [[315, 237], [332, 200], [317, 154]],
  [[236, 285], [302, 331], [370, 354], [447, 356], [553, 289], [556, 191]],
].map((road) => road.map(([x, y]) => ({ x, y })))

export const lakeLandmarks = [
  { name: 'Имантау', latitude: 53.013528, longitude: 68.271494, label: { x: 125, y: 220 },
    shape: 'M132 172c28-17 54 6 64 31s-2 43 17 62c-21 21-39 5-52-6-24-18-53 0-57-29s8-44 28-58Z' },
  { name: 'Шалкар', latitude: 53.193089, longitude: 68.407463, label: { x: 408, y: 106 },
    shape: 'M401 81c14-14 38-16 55-6 15 9 21 25 9 39-12 14-33 21-54 15-21-7-25-33-10-48Z' },
]

const gapSquared = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const key = (point: Point) => `${point.x},${point.y}`
export const roadPoints = (points: Point[]) => points.map(key).join(' ')
const segments = diagramRoads.flatMap((road) => road.slice(1).map((end, i) => ({ start: road[i], end })))

function project(point: Point) {
  let bestIndex = 0
  let bestT = 0
  let closest = segments[0].start
  let bestGap = Infinity

  for (const [i, { start, end }] of segments.entries()) {
    const dx = end.x - start.x
    const dy = end.y - start.y
    const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / (dx * dx + dy * dy)))
    const at = t === 0 ? start : t === 1 ? end : { x: start.x + t * dx, y: start.y + t * dy }
    const gap = gapSquared(point, at)
    if (gap < bestGap) {
      bestGap = gap
      bestIndex = i
      bestT = t
      closest = at
    }
  }
  return { index: bestIndex, t: bestT, point: closest }
}

export const pointOnDiagram = (point: Point) => project(point).point

type Connection = { to: string; length: number }

function shortestPath(graph: Map<string, Connection[]>, start: string, end: string, stops: Set<string>) {
  const unvisited = new Set(graph.keys())
  const lengths = new Map([[start, 0]])
  const previous = new Map<string, string>()
  while (unvisited.size) {
    let current = ''
    let best = Infinity
    for (const candidate of unvisited) {
      const length = lengths.get(candidate) ?? Infinity
      if (length < best) {
        best = length
        current = candidate
      }
    }
    if (!current || current === end) break
    unvisited.delete(current)
    for (const { to, length } of graph.get(current) ?? []) {
      // Prefer reaching a numbered pickup in sequence over passing it as through traffic.
      const next = best + length + (to !== end && stops.has(to) ? 1000 : 0)
      if (next < (lengths.get(to) ?? Infinity)) {
        previous.set(to, current)
        lengths.set(to, next)
      }
    }
  }

  const path: string[] = []
  for (let node: string | undefined = end; node && node !== start; node = previous.get(node)) {
    path.unshift(node)
    if (!previous.has(node)) return []
  }
  return path
}

export function diagramRoute(waypoints: Point[]) {
  const attached = waypoints.map(project)
  const graph = new Map<string, Connection[]>()
  const split = new Map<number, { t: number; point: Point }[]>()
  for (const { index, t, point } of attached) {
    if (t === 0 || t === 1) continue
    const points = split.get(index) ?? []
    points.push({ t, point })
    split.set(index, points)
  }

  for (const [i, { start, end }] of segments.entries()) {
    const between = (split.get(i) ?? []).sort((a, b) => a.t - b.t)
    const points = [start, ...between.map(({ point }) => point), end]
    for (let j = 1; j < points.length; j++) {
      const a = key(points[j - 1])
      const b = key(points[j])
      if (a === b) continue
      const length = Math.sqrt(gapSquared(points[j - 1], points[j]))
      graph.set(a, [...(graph.get(a) ?? []), { to: b, length }])
      graph.set(b, [...(graph.get(b) ?? []), { to: a, length }])
    }
  }

  const ordered = attached.map(({ point }) => key(point))
  if (ordered.length < 2) return ''
  const stops = new Set(ordered)
  const line = [ordered[0]]
  for (let i = 1; i < ordered.length; i++) {
    const path = shortestPath(graph, ordered[i - 1], ordered[i], stops)
    if (!path.length && ordered[i] !== ordered[i - 1]) return ''
    line.push(...path)
  }
  return line.join(' ')
}
