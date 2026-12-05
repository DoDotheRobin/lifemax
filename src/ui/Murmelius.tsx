import { useEffect, useState } from 'preact/hooks';

export type Pose = 'normal' | 'jubeln' | 'stark' | 'warten' | 'denken';

/** Simple drawn placeholder (helmet with tall crest) shown until the PNGs exist. */
function Placeholder() {
  return (
    <svg class="murmelius-svg" viewBox="0 0 120 140" aria-hidden="true" focusable="false">
      <g stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none">
        <path d="M44 40 C40 10 52 4 60 4 C68 4 80 10 76 40 Z" fill="var(--gold)" />
        <circle cx="60" cy="82" r="42" fill="var(--card)" />
        <path d="M18 70 C18 40 40 32 60 32 C80 32 102 40 102 70 Z" fill="var(--gold)" />
        <circle cx="24" cy="62" r="12" fill="var(--card)" />
        <circle cx="96" cy="62" r="12" fill="var(--card)" />
        <circle cx="44" cy="84" r="4" fill="currentColor" />
        <circle cx="76" cy="84" r="4" fill="currentColor" />
        <path d="M56 94 L64 94 L60 100 Z" fill="currentColor" />
        <path d="M48 106 Q60 116 72 106" />
        <path d="M54 100 L54 108 M66 100 L66 108" stroke-width="3" />
      </g>
    </svg>
  );
}

interface Props {
  pose: Pose;
  say?: string;
}

export function Murmelius({ pose, say }: Props) {
  const [failed, setFailed] = useState(false);
  // A missing image for one pose must not hide the images of later poses.
  useEffect(() => setFailed(false), [pose]);
  return (
    <div class={`murmelius murmelius--${pose}`}>
      {failed ? (
        <Placeholder />
      ) : (
        <img
          class="murmelius-img"
          src={`${import.meta.env.BASE_URL}maskottchen/${pose}.png`}
          alt=""
          onError={() => setFailed(true)}
        />
      )}
      {say && <p class="bubble">{say}</p>}
    </div>
  );
}

/** Small laurel sign for personal bests. */
export function Laurel() {
  return (
    <svg class="laurel" viewBox="0 0 48 32" width="36" height="24" aria-hidden="true" focusable="false">
      <g fill="var(--gold)" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round">
        <path d="M22 28 C6 26 2 14 4 4 C14 6 22 14 22 28 Z" />
        <path d="M26 28 C42 26 46 14 44 4 C34 6 26 14 26 28 Z" />
      </g>
    </svg>
  );
}
