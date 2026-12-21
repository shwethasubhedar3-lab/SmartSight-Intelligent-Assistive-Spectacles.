import type { SmartSightPacket, VoiceSettings } from '../types/smartsight';
import { getNearestDistance } from './dataProcessor';

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function buildAnnouncementText(packet: SmartSightPacket, isSimulated: boolean): string {
  const { direction, alert_level, left_distance, right_distance, front_distance } = packet;
  const prefix = isSimulated ? 'Simulated alert. ' : '';

  if (direction === 'CLEAR') {
    return `${prefix}Path ahead is clear.`;
  }

  let directionPhrase = '';
  let relevantDistance: number | null = null;

  switch (direction) {
    case 'LEFT':
      directionPhrase = 'on your left';
      relevantDistance = left_distance;
      break;
    case 'RIGHT':
      directionPhrase = 'on your right';
      relevantDistance = right_distance;
      break;
    case 'FRONT':
      directionPhrase = 'straight ahead';
      relevantDistance = front_distance;
      break;
    case 'BOTH':
      directionPhrase = 'on both sides';
      relevantDistance = getNearestDistance(left_distance, right_distance, front_distance);
      break;
    default:
      directionPhrase = 'nearby';
      relevantDistance = getNearestDistance(left_distance, right_distance, front_distance);
  }

  const distClause = relevantDistance !== null ? `, ${Math.round(relevantDistance)} centimeters` : '';

  if (alert_level === 'HIGH') {
    return `${prefix}Warning. Close obstacle ${directionPhrase}${distClause}.`;
  }
  if (alert_level === 'MEDIUM') {
    return `${prefix}Caution. Obstacle detected ${directionPhrase}${distClause}.`;
  }
  return `${prefix}Obstacle detected ${directionPhrase}${distClause}.`;
}

export class VoiceAssistant {
  private lastSignature = '';
  private lastSpokenAt = 0;

  public resetDeduplication(): void {
    this.lastSignature = '';
    this.lastSpokenAt = 0;
  }

  public stop(): void {
    if (!isSpeechSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }

  public speakText(text: string, settings: VoiceSettings, interrupt = true): boolean {
    if (!isSpeechSupported() || !text.trim()) return false;
    try {
      if (interrupt) {
        window.speechSynthesis.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = Math.min(2, Math.max(0.5, settings.rate));
      utterance.volume = Math.min(1, Math.max(0, settings.volume));
      utterance.pitch = 1.0;

      if (settings.voiceURI) {
        const match = getAvailableVoices().find((v) => v.voiceURI === settings.voiceURI);
        if (match) utterance.voice = match;
      }

      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Speaks obstacle alerts while avoiding repeated announcements of the exact
   * same unchanged alert within the configured cooldown window.
   */
  public announcePacket(
    packet: SmartSightPacket,
    settings: VoiceSettings,
    isSimulated: boolean,
    force = false
  ): string | null {
    if (!settings.enabled && !force) return null;
    if (packet.direction === 'CLEAR' && !settings.announceClear && !force) return null;
    if (packet.status === 'UNKNOWN' && !force) return null;

    const signature = `${packet.direction}|${packet.alert_level}|${isSimulated ? 'SIM' : 'HW'}`;
    const now = Date.now();
    const cooldownMs = Math.max(1, settings.repeatCooldownSec) * 1000;

    if (!force && signature === this.lastSignature && now - this.lastSpokenAt < cooldownMs) {
      return null;
    }

    const message = buildAnnouncementText(packet, isSimulated);
    const shouldInterrupt = force || (settings.highPriorityInterrupt && packet.alert_level === 'HIGH');
    const spoke = this.speakText(message, settings, shouldInterrupt);

    if (spoke) {
      this.lastSignature = signature;
      this.lastSpokenAt = now;
      return message;
    }
    return null;
  }
}
