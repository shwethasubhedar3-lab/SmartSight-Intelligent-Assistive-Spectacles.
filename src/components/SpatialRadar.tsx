import { formatDistance } from '../core/dataProcessor';
import type { AlertThresholds, ProcessedReading } from '../types/smartsight';

interface SpatialRadarProps {
  reading: ProcessedReading | null;
  thresholds: AlertThresholds;
}

function getZoneTone(distance: number | null, thresholds: AlertThresholds): 'none' | 'high' | 'medium' | 'low' {
  if (distance === null) return 'none';
  if (distance <= thresholds.highCm) return 'high';
  if (distance <= thresholds.mediumCm) return 'medium';
  return 'low';
}

function arcColorClasses(tone: 'none' | 'high' | 'medium' | 'low'): string {
  switch (tone) {
    case 'high':
      return 'stroke-red-600 dark:stroke-red-500';
    case 'medium':
      return 'stroke-amber-500 dark:stroke-amber-400';
    case 'low':
      return 'stroke-emerald-600 dark:stroke-emerald-400';
    default:
      return 'stroke-slate-200 dark:stroke-slate-800';
  }
}

function fillToneClasses(tone: 'none' | 'high' | 'medium' | 'low'): string {
  switch (tone) {
    case 'high':
      return 'fill-red-500/18 dark:fill-red-500/20';
    case 'medium':
      return 'fill-amber-400/18 dark:fill-amber-400/18';
    case 'low':
      return 'fill-emerald-500/12 dark:fill-emerald-500/12';
    default:
      return 'fill-slate-100/60 dark:fill-slate-800/30';
  }
}

function textToneClasses(tone: 'none' | 'high' | 'medium' | 'low'): string {
  switch (tone) {
    case 'high':
      return 'fill-red-700 dark:fill-red-400';
    case 'medium':
      return 'fill-amber-700 dark:fill-amber-300';
    case 'low':
      return 'fill-emerald-700 dark:fill-emerald-400';
    default:
      return 'fill-slate-400 dark:fill-slate-500';
  }
}

function computeDistanceRadius(distance: number | null, maxDisplayCm = 250): number {
  if (distance === null) return 0;
  const clamped = Math.max(10, Math.min(maxDisplayCm, distance));
  const ratio = clamped / maxDisplayCm;
  // Map closer obstacles closer to center (min radius 58, max 158)
  return 58 + ratio * 100;
}

export function SpatialRadar({ reading, thresholds }: SpatialRadarProps) {
  const left = reading?.packet.left_distance ?? null;
  const front = reading?.packet.front_distance ?? null;
  const right = reading?.packet.right_distance ?? null;

  const leftTone = getZoneTone(left, thresholds);
  const frontTone = getZoneTone(front, thresholds);
  const rightTone = getZoneTone(right, thresholds);

  const cx = 220;
  const cy = 205;

  const polar = (radius: number, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  };

  const sectorPath = (r: number, startDeg: number, endDeg: number) => {
    const p1 = polar(r, startDeg);
    const p2 = polar(r, endDeg);
    return `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y} Z`;
  };

  const arcPath = (r: number, startDeg: number, endDeg: number) => {
    const p1 = polar(r, startDeg);
    const p2 = polar(r, endDeg);
    return `M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}`;
  };

  const leftR = computeDistanceRadius(left);
  const frontR = computeDistanceRadius(front);
  const rightR = computeDistanceRadius(right);

  const leftMarker = polar(leftR || 120, -145);
  const frontMarker = polar(frontR || 120, -90);
  const rightMarker = polar(rightR || 120, -35);

  return (
    <div className="w-full">
      <svg
        viewBox="0 0 440 245"
        className="w-full max-w-[520px] h-auto mx-auto block"
        role="img"
        aria-label={`Spatial obstacle view. Left: ${formatDistance(left)}. Front: ${formatDistance(front)}. Right: ${formatDistance(right)}.`}
      >
        {/* Range guide rings */}
        {[60, 110, 160].map((r) => (
          <path
            key={r}
            d={arcPath(r, -172, -8)}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="1"
            strokeDasharray={r === 160 ? undefined : '4 4'}
          />
        ))}

        {/* Sector dividers */}
        {[-120, -60].map((angle) => {
          const p = polar(166, angle);
          return (
            <line
              key={angle}
              x1={cx}
              y1={cy}
              x2={p.x}
              y2={p.y}
              className="stroke-slate-200 dark:stroke-slate-800"
              strokeWidth="1"
            />
          );
        })}

        {/* Active filled detection sectors */}
        {left !== null && (
          <path
            d={sectorPath(leftR, -170, -121)}
            className={`${fillToneClasses(leftTone)} transition-all duration-200`}
          />
        )}
        {front !== null && (
          <path
            d={sectorPath(frontR, -119, -61)}
            className={`${fillToneClasses(frontTone)} transition-all duration-200`}
          />
        )}
        {right !== null && (
          <path
            d={sectorPath(rightR, -59, -10)}
            className={`${fillToneClasses(rightTone)} transition-all duration-200`}
          />
        )}

        {/* Active arc strokes showing measured distance */}
        <path
          d={arcPath(left !== null ? leftR : 160, -170, -121)}
          fill="none"
          className={`${arcColorClasses(leftTone)} transition-all duration-200`}
          strokeWidth={left !== null ? 3.5 : 1}
          strokeLinecap="round"
        />
        <path
          d={arcPath(front !== null ? frontR : 160, -119, -61)}
          fill="none"
          className={`${arcColorClasses(frontTone)} transition-all duration-200`}
          strokeWidth={front !== null ? 3.5 : 1}
          strokeLinecap="round"
          strokeDasharray={front === null ? '4 4' : undefined}
        />
        <path
          d={arcPath(right !== null ? rightR : 160, -59, -10)}
          fill="none"
          className={`${arcColorClasses(rightTone)} transition-all duration-200`}
          strokeWidth={right !== null ? 3.5 : 1}
          strokeLinecap="round"
        />

        {/* Obstacle position markers */}
        {left !== null && (
          <circle
            cx={leftMarker.x}
            cy={leftMarker.y}
            r="5"
            className="fill-white dark:fill-slate-950 stroke-current"
            strokeWidth="2.5"
            style={{
              color:
                leftTone === 'high'
                  ? '#dc2626'
                  : leftTone === 'medium'
                    ? '#d97706'
                    : '#059669',
            }}
          />
        )}
        {front !== null && (
          <circle
            cx={frontMarker.x}
            cy={frontMarker.y}
            r="5"
            className="fill-white dark:fill-slate-950 stroke-current"
            strokeWidth="2.5"
            style={{
              color:
                frontTone === 'high'
                  ? '#dc2626'
                  : frontTone === 'medium'
                    ? '#d97706'
                    : '#059669',
            }}
          />
        )}
        {right !== null && (
          <circle
            cx={rightMarker.x}
            cy={rightMarker.y}
            r="5"
            className="fill-white dark:fill-slate-950 stroke-current"
            strokeWidth="2.5"
            style={{
              color:
                rightTone === 'high'
                  ? '#dc2626'
                  : rightTone === 'medium'
                    ? '#d97706'
                    : '#059669',
            }}
          />
        )}

        {/* Distance zone labels */}
        <text
          x="52"
          y="148"
          textAnchor="middle"
          className="font-sans text-[11px] font-medium fill-slate-500 dark:fill-slate-400"
        >
          Left
        </text>
        <text
          x="52"
          y="167"
          textAnchor="middle"
          className={`font-mono text-[14px] font-semibold tabular-nums ${textToneClasses(leftTone)}`}
        >
          {formatDistance(left)}
        </text>

        <text
          x={cx}
          y="22"
          textAnchor="middle"
          className="font-sans text-[11px] font-medium fill-slate-500 dark:fill-slate-400"
        >
          Front
        </text>
        <text
          x={cx}
          y="40"
          textAnchor="middle"
          className={`font-mono text-[14px] font-semibold tabular-nums ${textToneClasses(frontTone)}`}
        >
          {formatDistance(front)}
        </text>

        <text
          x="388"
          y="148"
          textAnchor="middle"
          className="font-sans text-[11px] font-medium fill-slate-500 dark:fill-slate-400"
        >
          Right
        </text>
        <text
          x="388"
          y="167"
          textAnchor="middle"
          className={`font-mono text-[14px] font-semibold tabular-nums ${textToneClasses(rightTone)}`}
        >
          {formatDistance(right)}
        </text>

        {/* Range ticks */}
        <text
          x={cx + 5}
          y={cy - 62}
          className="font-mono text-[9px] fill-slate-400 dark:fill-slate-500 tabular-nums"
        >
          {thresholds.highCm}
        </text>
        <text
          x={cx + 5}
          y={cy - 112}
          className="font-mono text-[9px] fill-slate-400 dark:fill-slate-500 tabular-nums"
        >
          {thresholds.mediumCm}
        </text>

        {/* Spectacles anchor at bottom center */}
        <g transform={`translate(${cx - 26}, ${cy - 10})`}>
          <circle
            cx="12"
            cy="12"
            r="9"
            className="fill-slate-900 dark:fill-slate-100 stroke-slate-900 dark:stroke-slate-100"
            strokeWidth="1.5"
            fillOpacity="0.08"
          />
          <circle
            cx="40"
            cy="12"
            r="9"
            className="fill-slate-900 dark:fill-slate-100 stroke-slate-900 dark:stroke-slate-100"
            strokeWidth="1.5"
            fillOpacity="0.08"
          />
          <path
            d="M21 11C23.5 9.2 28.5 9.2 31 11"
            className="stroke-slate-900 dark:stroke-slate-100"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M3 10L0 13M49 10L52 13"
            className="stroke-slate-900 dark:stroke-slate-100"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        <text
          x={cx}
          y="233"
          textAnchor="middle"
          className="font-sans text-[11px] font-medium fill-slate-500 dark:fill-slate-400"
        >
          {reading ? 'Wearer orientation (top-down)' : 'Waiting for sensor data'}
        </text>
      </svg>
    </div>
  );
}
