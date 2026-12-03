interface Props {
  /** Name used in the screen reader summary, e.g. "Bankdrücken". */
  title: string;
  /** Values, oldest first. */
  values: number[];
  format: (n: number) => string;
  /** "high": the highest value is the best (weight); "low": the lowest (run time). */
  better: 'high' | 'low';
  bestWord: string;
}

const W = 360;
const H = 220;
const PAD_X = 28;
const PAD_TOP = 52;
const PAD_BOTTOM = 52;
/** 26 viewBox units render at about 23px on a 320px wide screen. */
const FONT = 26;

export function LineChart({ title, values, format, better, bestWord }: Props) {
  if (values.length === 0) return null;
  const bestValue = better === 'high' ? Math.max(...values) : Math.min(...values);
  const bestIndex = values.lastIndexOf(bestValue);
  const lastIndex = values.length - 1;
  const min = Math.min(...values);
  const max = Math.max(...values);

  const x = (i: number) => (values.length === 1 ? W / 2 : PAD_X + (i * (W - 2 * PAD_X)) / (values.length - 1));
  const y = (v: number) => (max === min ? H / 2 : PAD_TOP + ((max - v) * (H - PAD_TOP - PAD_BOTTOM)) / (max - min));
  const anchor = (px: number) => (px < 80 ? 'start' : px > W - 80 ? 'end' : 'middle');

  // Label goes on the side away from the line: above a local high, below a local low.
  const labelY = (i: number) => {
    const neighbours = [values[i - 1], values[i + 1]].filter((n): n is number => n !== undefined);
    const avg = neighbours.length ? neighbours.reduce((a, b) => a + b, 0) / neighbours.length : -Infinity;
    return avg > values[i] ? y(values[i]) + 42 : y(values[i]) - 20;
  };

  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const label = `Verlauf ${title}, ${values.length} ${values.length === 1 ? 'Training' : 'Trainings'}, ${bestWord} ${format(bestValue)}`;

  return (
    <svg
      class="chart"
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={label}
      style={{ color: 'inherit', display: 'block', maxWidth: '100%', height: 'auto' }}
    >
      {values.length > 1 && (
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          stroke-width="5"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
      )}
      {values.map((v, i) =>
        i === bestIndex ? (
          // Best value: a square, not a circle (shape instead of colour).
          <rect
            key={i}
            x={x(i) - 11}
            y={y(v) - 11}
            width="22"
            height="22"
            fill="currentColor"
            stroke="currentColor"
            stroke-width="3"
          />
        ) : (
          <circle key={i} cx={x(i)} cy={y(v)} r="7" fill="currentColor" />
        ),
      )}
      <text
        x={x(bestIndex)}
        y={labelY(bestIndex)}
        text-anchor={anchor(x(bestIndex))}
        font-size={FONT}
        font-weight="700"
        fill="currentColor"
      >
        {format(bestValue)}
      </text>
      {lastIndex !== bestIndex && (
        <text
          x={x(lastIndex)}
          y={labelY(lastIndex)}
          text-anchor={anchor(x(lastIndex))}
          font-size={FONT}
          font-weight="700"
          fill="currentColor"
        >
          {format(values[lastIndex])}
        </text>
      )}
    </svg>
  );
}
