// Ink keys: . = empty, R = 鱼梁, T = 苇角, G = 星砂.
function ink(rows) {
  return Object.freeze(rows.join('').split(''));
}

function level({ initial, target, tides, solution, ...details }) {
  return Object.freeze({
    ...details,
    size: initial.length,
    moveLimit: tides.length,
    initial: ink(initial),
    target: ink(target),
    tides: Object.freeze(tides.map(([axis, delta]) => Object.freeze({ axis, delta }))),
    solution: Object.freeze(solution.map(([stamp, row, col]) => Object.freeze({ stamp, row, col }))),
  });
}

// Each target is fixed plate data transcribed from a forward run of its solution.
// Coordinates are zero-based and identify the top-left corner of the stamp.
export const LEVELS = Object.freeze([
  level({
    id: 'estuary',
    name: '一线潮',
    hint: '每次都向右推。试试把鱼梁放在靠右的位置，看湿墨怎样回到左边。',
    initial: ['....', '....', '....', '....'],
    target: ['R..R', '.T..', '.TTG', '...G'],
    tides: [['row', 1], ['row', 1], ['row', 1]],
    solution: [['R', 0, 2], ['T', 1, 0], ['G', 2, 2]],
  }),
  level({
    id: 'crosscurrent',
    name: '回水湾',
    hint: '竖潮也会移动已有的墨。第二印下落前，看看它的落点列里有哪些墨迹。',
    initial: ['....T', '...G.', '.....', '.R...', '.....'],
    target: ['..T.T', '..T.G', 'TRG..', '.R.RG', '.....'],
    tides: [['row', 1], ['col', -1], ['row', -1]],
    solution: [['T', 1, 1], ['R', 3, 2], ['G', 2, 3]],
  }),
  level({
    id: 'springtide',
    name: '满汐',
    hint: '同一列可以先下后上。沿着样张里的金色星砂倒推每一步。',
    initial: ['G...R', 'R....', 'T...R', '.....', '...T.'],
    target: ['G...R', '.T.TR', 'T.TRR', '...GR', '...TG'],
    tides: [['col', 1], ['row', -1], ['col', -1]],
    solution: [['G', 3, 3], ['T', 1, 2], ['R', 3, 3]],
  }),
]);
