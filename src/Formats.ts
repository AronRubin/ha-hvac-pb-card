/** Writes times, temperatures and amounts the way the user's Home Assistant does. */
export class Formats {
  readonly #time: Intl.DateTimeFormat;
  readonly #parts: Intl.DateTimeFormat;
  readonly #number: Intl.NumberFormat;
  readonly #twelve: boolean;

  constructor(options: { language?: string; hour12?: boolean; timeZone?: string } = {}) {
    const { language = 'en', hour12, timeZone } = options;
    const zone = timeZone ? { timeZone } : {};
    this.#time = new Intl.DateTimeFormat(language, {
      hour: 'numeric', minute: '2-digit', ...zone, ...(hour12 !== undefined && { hour12 }),
    });
    this.#parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...zone });
    this.#number = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    this.#twelve = this.#time.resolvedOptions().hour12 ?? false;
  }

  /** Minutes after midnight, on the clock the user reads. */
  minutesOfDay(at: number): number {
    const [hours, minutes] = this.#parts.format(at).split(':').map(Number);
    return hours! * 60 + minutes!;
  }

  time(at: number): string {
    return this.clock(this.minutesOfDay(at));
  }

  /** "10 pm", "6:30 am", "noon" or "22:00". */
  clock(minutesOfDay: number): string {
    const hours = Math.floor(minutesOfDay / 60) % 24;
    const minutes = String(minutesOfDay % 60).padStart(2, '0');
    if (this.#twelve && minutesOfDay % 720 === 0) return hours ? 'noon' : 'midnight';
    if (!this.#twelve) return `${String(hours).padStart(2, '0')}:${minutes}`;
    return `${hours % 12 || 12}${minutes === '00' ? '' : `:${minutes}`} ${hours < 12 ? 'am' : 'pm'}`;
  }

  degrees(value: number): string {
    return `${whole(value)}°`;
  }

  /** "+3°" or "−4°". */
  gap(value: number): string {
    const rounded = Math.round(value);
    return rounded > 0 ? `+${rounded}°` : `${whole(rounded)}°`;
  }

  range(low: number, high: number): string {
    return Math.round(low) === Math.round(high) ? this.degrees(low) : `${whole(low)}–${this.degrees(high)}`;
  }

  number(value: number): string {
    return this.#number.format(value);
  }

  duration(milliseconds: number): string {
    const minutes = Math.round(milliseconds / 60_000);
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ');
  }
}

const whole = (value: number): string => String(Math.round(value) || 0).replace('-', '−');
