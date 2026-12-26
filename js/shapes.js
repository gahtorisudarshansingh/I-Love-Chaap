// Reads the shapes of the food. They are written as a walk over each surface: a triangle hangs on an edge that is
// already there, so only its third corner has to be named, and a new corner is stored as the distance from where a
// flat sheet would put it. That makes a dish about a third of the size it would be as plain lists of points.
//
//   header  four numbers: triangles, corners named, new corners, drizzle marks
//   then    how the walk goes on from each triangle, corner names (low and high bytes),
//           distances (low bytes per axis, high bytes per axis), drizzle marks

export function shapeReader(buffer, bits) {
  const [triangles, names, corners, marks] = new Uint32Array(buffer, 0, 4);
  let at = 16;
  const take = (length) => { const part = new Uint8Array(buffer, at, length); at += length; return part; };
  const ways = take(triangles);
  const nameLow = take(names);
  const nameHigh = take(names);
  const stepLow = take(corners * 3);
  const stepHigh = take(corners * 3);
  const drizzle = take(marks);
  const top = 2 ** bits - 1;
  let way = 0;
  let name = 0;
  let corner = 0;
  let mark = 0;

  // Pieces have to be read in the order they are listed.
  return ({ min, ext, r, k: [count, faces] }) => {
    const grid = new Int32Array(count * 3);
    const index = new (count > 65535 ? Uint32Array : Uint16Array)(faces * 3);
    const queue = new Int32Array((faces + 3) * 3);
    let placed = 0;
    let written = 0;

    const put = (x, y, z) => {
      const back = nameLow[name] | (nameHigh[name] << 8);
      name += 1;
      if (back) return placed - back;
      const guess = [x, y, z];
      for (let axis = 0; axis < 3; axis++) {
        const step = stepLow[corner + corners * axis] | (stepHigh[corner + corners * axis] << 8);
        grid[placed * 3 + axis] = guess[axis] + ((step >>> 1) ^ -(step & 1));
      }
      corner += 1;
      placed += 1;
      return placed - 1;
    };
    const beside = (v) => (v < 0 ? put(0, 0, 0) : put(grid[v * 3], grid[v * 3 + 1], grid[v * 3 + 2]));

    while (written < faces) {
      let head = 0;
      let tail = 0;
      const push = (times, u, v, w) => {
        for (let i = 0; i < times; i++) { queue[tail] = u; queue[tail + 1] = v; queue[tail + 2] = w; tail += 3; }
      };
      const a = beside(placed - 1);
      const b = beside(a);
      const c = beside(b);
      index.set([a, b, c], written * 3);
      written += 1;
      const first = ways[way];
      way += 1;
      push(first & 3, a, b, c);
      push((first >> 2) & 3, b, c, a);
      push((first >> 4) & 3, c, a, b);
      while (head < tail) {
        const u = queue[head];
        const v = queue[head + 1];
        const w = queue[head + 2];
        head += 3;
        const x = put(grid[u * 3] + grid[v * 3] - grid[w * 3], grid[u * 3 + 1] + grid[v * 3 + 1] - grid[w * 3 + 1], grid[u * 3 + 2] + grid[v * 3 + 2] - grid[w * 3 + 2]);
        const next = ways[way];
        way += 1;
        index[written * 3] = next & 64 ? u : v;
        index[written * 3 + 1] = next & 64 ? v : u;
        index[written * 3 + 2] = x;
        written += 1;
        push(next & 3, v, x, u);
        push((next >> 2) & 3, x, u, v);
      }
    }

    const position = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) position[i] = min[i % 3] + (grid[i] / top) * ext[i % 3];
    let along = null;
    if (r === 'draw') {                                // how far along its line each corner of a drizzle lies
      along = Float32Array.from({ length: count }, (_, i) => drizzle[mark + i] / 255);
      mark += count;
    }
    return { position, index, along };
  };
}
