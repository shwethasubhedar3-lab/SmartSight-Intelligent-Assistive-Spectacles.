import type {
  AlertLevel,
  AlertThresholds,
  Direction,
  ObstacleStatus,
  SmartSightPacket,
} from '../types/smartsight';

const VALID_DIRECTIONS: Direction[] = ['LEFT', 'RIGHT', 'FRONT', 'BOTH', 'CLEAR'];
const VALID_ALERT_LEVELS: AlertLevel[] = ['LOW', 'MEDIUM', 'HIGH'];
const VALID_STATUSES: ObstacleStatus[] = ['OBSTACLE', 'CLEAR', 'UNKNOWN'];

export interface ParseResult {
  ok: true;
  packet: SmartSightPacket;
}

export interface ParseFailure {
  ok: false;
  error: string;
  raw?: string;
}

export type NormalizeResult = ParseResult | ParseFailure;

/**
 * Safely parses a distance value without ever coercing missing/invalid values to 0.
 * Treats null, undefined, empty string, "N/A", "--", negative values, and NaN as null.
 */
export function parseDistance(value: unknown, maxValidCm = 450): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return null;

  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if (
      trimmed === '' ||
      trimmed === 'null' ||
      trimmed === 'undefined' ||
      trimmed === 'n/a' ||
      trimmed === 'na' ||
      trimmed === 'none' ||
      trimmed === '--' ||
      trimmed === '-' ||
      trimmed === 'nan' ||
      trimmed === 'timeout' ||
      trimmed === 'err' ||
      trimmed === 'error'
    ) {
      return null;
    }
    // Strip trailing units like "cm"
    const numericStr = trimmed.replace(/\s*cm$/i, '');
    const parsed = Number(numericStr);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > maxValidCm) {
      return null;
    }
    return Math.round(parsed);
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > maxValidCm) {
      return null;
    }
    return Math.round(value);
  }

  return null;
}

export function formatDistance(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${Math.round(value)} cm`;
}

export function getNearestDistance(
  left: number | null,
  right: number | null,
  front: number | null
): number | null {
  const candidates = [left, right, front].filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}

/**
 * Derives obstacle direction from available sensor readings.
 * Only considers sensors that returned non-null values.
 */
export function deriveDirection(
  left: number | null,
  right: number | null,
  front: number | null,
  thresholds: AlertThresholds
): Direction {
  const warningLimit = thresholds.mediumCm;
  const leftHit = left !== null && left <= warningLimit;
  const rightHit = right !== null && right <= warningLimit;
  const frontHit = front !== null && front <= warningLimit;

  if (leftHit && rightHit) return 'BOTH';
  if (frontHit && !leftHit && !rightHit) return 'FRONT';
  if (frontHit && leftHit && rightHit) return 'BOTH';
  if (leftHit && !rightHit) {
    if (frontHit && front !== null && left !== null && front < left) return 'FRONT';
    return 'LEFT';
  }
  if (rightHit && !leftHit) {
    if (frontHit && front !== null && right !== null && front < right) return 'FRONT';
    return 'RIGHT';
  }
  return 'CLEAR';
}

/**
 * Derives alert severity based on the closest valid sensor reading.
 */
export function deriveAlertLevel(
  left: number | null,
  right: number | null,
  front: number | null,
  thresholds: AlertThresholds
): AlertLevel {
  const nearest = getNearestDistance(left, right, front);
  if (nearest === null) return 'LOW';
  if (nearest <= thresholds.highCm) return 'HIGH';
  if (nearest <= thresholds.mediumCm) return 'MEDIUM';
  return 'LOW';
}

export function deriveStatus(
  left: number | null,
  right: number | null,
  front: number | null,
  direction: Direction
): ObstacleStatus {
  if (left === null && right === null && front === null) {
    return 'UNKNOWN';
  }
  return direction === 'CLEAR' ? 'CLEAR' : 'OBSTACLE';
}

function normalizeDirection(value: unknown): Direction | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (upper === 'CENTER' || upper === 'AHEAD' || upper === 'FORWARD') return 'FRONT';
  if (upper === 'ALL' || upper === 'LEFT_RIGHT' || upper === 'L+R') return 'BOTH';
  if (upper === 'NONE' || upper === 'SAFE') return 'CLEAR';
  return VALID_DIRECTIONS.includes(upper as Direction) ? (upper as Direction) : null;
}

function normalizeAlertLevel(value: unknown): AlertLevel | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (upper === 'CRITICAL' || upper === 'DANGER' || upper === 'SEVERE') return 'HIGH';
  if (upper === 'WARNING' || upper === 'WARN' || upper === 'MODERATE' || upper === 'MED') {
    return 'MEDIUM';
  }
  if (upper === 'SAFE' || upper === 'NONE' || upper === 'NORMAL' || upper === 'INFO') {
    return 'LOW';
  }
  return VALID_ALERT_LEVELS.includes(upper as AlertLevel) ? (upper as AlertLevel) : null;
}

function normalizeStatus(value: unknown): ObstacleStatus | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (upper === 'DETECTED' || upper === 'ALERT' || upper === 'BLOCKED') return 'OBSTACLE';
  if (upper === 'SAFE' || upper === 'OK' || upper === 'NONE') return 'CLEAR';
  return VALID_STATUSES.includes(upper as ObstacleStatus) ? (upper as ObstacleStatus) : null;
}

function normalizeTimestamp(value: unknown): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}

/**
 * Converts a parsed plain object (from JSON, WebSocket, HTTP, Bridge, or Demo)
 * into a validated SmartSightPacket.
 */
export function normalizeObjectPacket(
  input: Record<string, unknown>,
  thresholds: AlertThresholds,
  options?: { allowDerivedWhenMissing?: boolean }
): NormalizeResult {
  const allowDerived = options?.allowDerivedWhenMissing ?? true;

  const hasAnySensorField =
    'left_distance' in input ||
    'right_distance' in input ||
    'front_distance' in input ||
    'left' in input ||
    'right' in input ||
    'front' in input ||
    'L' in input ||
    'R' in input ||
    'F' in input ||
    'l_dist' in input ||
    'r_dist' in input ||
    'f_dist' in input ||
    'direction' in input;

  if (!hasAnySensorField) {
    return {
      ok: false,
      error:
        'Incoming object does not contain recognizable SmartSight fields (left_distance, right_distance, front_distance, or direction).',
    };
  }

  const rawLeft =
    input.left_distance ?? input.left ?? input.l_dist ?? input.L ?? input.leftCm ?? null;
  const rawRight =
    input.right_distance ?? input.right ?? input.r_dist ?? input.R ?? input.rightCm ?? null;
  const rawFront =
    input.front_distance ?? input.front ?? input.f_dist ?? input.F ?? input.frontCm ?? null;

  const left_distance = parseDistance(rawLeft, thresholds.maxValidCm);
  const right_distance = parseDistance(rawRight, thresholds.maxValidCm);
  const front_distance = parseDistance(rawFront, thresholds.maxValidCm);

  const explicitDir = normalizeDirection(input.direction ?? input.dir);
  const explicitAlert = normalizeAlertLevel(input.alert_level ?? input.alert ?? input.severity);
  const explicitStatus = normalizeStatus(input.status);

  if (
    left_distance === null &&
    right_distance === null &&
    front_distance === null &&
    explicitDir === null
  ) {
    return {
      ok: false,
      error:
        'All sensor distances are missing or out of range and no valid direction was provided.',
    };
  }

  const direction: Direction =
    explicitDir ??
    (allowDerived
      ? deriveDirection(left_distance, right_distance, front_distance, thresholds)
      : 'CLEAR');

  const alert_level: AlertLevel =
    explicitAlert ??
    (allowDerived
      ? deriveAlertLevel(left_distance, right_distance, front_distance, thresholds)
      : 'LOW');

  const status: ObstacleStatus =
    explicitStatus ?? deriveStatus(left_distance, right_distance, front_distance, direction);

  const packet: SmartSightPacket = {
    device: 'SMART_SPECTACLES',
    left_distance,
    right_distance,
    front_distance,
    direction,
    alert_level,
    status,
    timestamp: normalizeTimestamp(input.timestamp),
  };

  return { ok: true, packet };
}

/**
 * Parses a raw text line arriving from USB Serial, HC-05 SPP bridge,
 * WebSocket, HTTP response, or Verilog $display testbench output.
 *
 * Supported formats:
 * 1. JSON string: {"left_distance":80,"right_distance":35,"direction":"RIGHT","alert_level":"HIGH"}
 * 2. Key-Value pairs: L:80,R:35,F:null,DIR:RIGHT,ALERT:HIGH
 *    or Verilog $display: LEFT=80 RIGHT=35 FRONT=NA DIR=RIGHT ALERT=HIGH
 * 3. Numeric CSV (2 or 3 columns): 80,35  or  80,35,110
 */
export function parseRawInput(
  raw: string,
  thresholds: AlertThresholds
): NormalizeResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty payload received.', raw };
  }

  // 1. JSON attempt
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const res = normalizeObjectPacket(parsed as Record<string, unknown>, thresholds);
        if (!res.ok) return { ...res, raw: trimmed };
        return res;
      }
      return { ok: false, error: 'JSON payload must be an object.', raw: trimmed };
    } catch (err) {
      return {
        ok: false,
        error: `Invalid JSON: ${err instanceof Error ? err.message : 'parse error'}`,
        raw: trimmed,
      };
    }
  }

  // 2. Key-Value format (supports ":", "=", separators ",", ";", "|", or whitespace)
  if (/[=:]/.test(trimmed)) {
    const obj: Record<string, unknown> = {};
    const pairs = trimmed.split(/[,;|]+|\s+(?=[A-Za-z_]+[=:])/);
    let matchedAny = false;

    for (const pair of pairs) {
      const m = pair.trim().match(/^([A-Za-z_]+)\s*[:=]\s*([^\s,;|]+)$/);
      if (!m) continue;
      matchedAny = true;
      const key = m[1].toLowerCase();
      const val = m[2];
      if (key === 'l' || key === 'left' || key === 'left_distance' || key === 'ldist') {
        obj.left_distance = val;
      } else if (key === 'r' || key === 'right' || key === 'right_distance' || key === 'rdist') {
        obj.right_distance = val;
      } else if (key === 'f' || key === 'front' || key === 'front_distance' || key === 'fdist') {
        obj.front_distance = val;
      } else if (key === 'dir' || key === 'direction') {
        obj.direction = val;
      } else if (key === 'alert' || key === 'alert_level' || key === 'lvl' || key === 'level') {
        obj.alert_level = val;
      } else if (key === 'status' || key === 'state') {
        obj.status = val;
      } else if (key === 'ts' || key === 'timestamp' || key === 'time') {
        obj.timestamp = val;
      }
    }

    if (matchedAny) {
      const res = normalizeObjectPacket(obj, thresholds);
      if (!res.ok) return { ...res, raw: trimmed };
      return res;
    }
  }

  // 3. Simple CSV: left,right or left,right,front
  if (/^[\d.\-a-zA-Z/]+\s*,\s*[\d.\-a-zA-Z/]+(?:\s*,\s*[\d.\-a-zA-Z/]+)?$/.test(trimmed)) {
    const parts = trimmed.split(',').map((p) => p.trim());
    const obj: Record<string, unknown> = {
      left_distance: parts[0],
      right_distance: parts[1],
      front_distance: parts.length >= 3 ? parts[2] : null,
    };
    const res = normalizeObjectPacket(obj, thresholds);
    if (!res.ok) return { ...res, raw: trimmed };
    return res;
  }

  return {
    ok: false,
    error:
      'Unrecognized data format. Expected JSON, key-value pairs (e.g., L:80,R:35), or CSV (e.g., 80,35,null).',
    raw: trimmed,
  };
}

/**
 * Formats a concise human-readable timestamp for UI display.
 */
export function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid time';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
