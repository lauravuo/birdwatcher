import type { Sighting } from "../../types/sighting";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const TOP_BIRD_LIMIT = 5;

export interface DateParts {
	year: number;
	month: number;
	day: number;
	dayNumber: number;
	weekday: number;
}

export interface LoggingParts {
	date: string;
	dayNumber: number;
	hour: number;
}

export interface DayAggregate {
	sightings: Sighting[];
	memberIds: Set<string>;
	birdIds: Set<string>;
}

export interface WrappedMemberProfile {
	id: string;
	displayName: string;
	photoURL: string | null;
}

export const compareText = (left: string, right: string): number =>
	left < right ? -1 : left > right ? 1 : 0;

export const compareSightings = (left: Sighting, right: Sighting): number =>
	compareText(left.date, right.date) ||
	left.createdAt - right.createdAt ||
	compareText(left.userId, right.userId) ||
	compareText(left.birdId, right.birdId) ||
	compareText(left.id ?? "", right.id ?? "");

export function parseDate(date: string): DateParts | null {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

	const year = Number(date.slice(0, 4));
	const month = Number(date.slice(5, 7));
	const day = Number(date.slice(8, 10));
	const timestamp = Date.UTC(year, month - 1, day);
	const utcDate = new Date(timestamp);

	if (
		utcDate.getUTCFullYear() !== year ||
		utcDate.getUTCMonth() !== month - 1 ||
		utcDate.getUTCDate() !== day
	) {
		return null;
	}

	return {
		year,
		month,
		day,
		dayNumber: Math.floor(timestamp / DAY_MS),
		weekday: utcDate.getUTCDay(),
	};
}

export function getLoggingParts(
	formatter: Intl.DateTimeFormat,
	createdAt: number,
): LoggingParts {
	if (!Number.isFinite(createdAt)) {
		throw new TypeError("Sighting createdAt must be a finite epoch timestamp");
	}

	const parts = formatter.formatToParts(new Date(createdAt));
	const values = new Map(parts.map(({ type, value }) => [type, value]));
	const year = values.get("year");
	const month = values.get("month");
	const day = values.get("day");
	const hour = values.get("hour");

	if (!year || !month || !day || !hour) {
		throw new RangeError(
			"Could not format sighting createdAt in the requested time zone",
		);
	}

	const date = `${year.padStart(4, "0")}-${month}-${day}`;
	const dateParts = parseDate(date);
	const hourNumber = Number(hour);

	if (
		!dateParts ||
		!Number.isInteger(hourNumber) ||
		hourNumber < 0 ||
		hourNumber > 23
	) {
		throw new RangeError(
			"Could not format sighting createdAt in the requested time zone",
		);
	}

	return { date, dayNumber: dateParts.dayNumber, hour: hourNumber };
}

export function roundPercent(numerator: number, denominator: number): number {
	return Math.round((numerator / denominator) * 1000) / 10;
}

export function longestConsecutiveStreak(values: number[]): number {
	if (values.length === 0) return 0;

	const sortedValues = [...new Set(values)].sort((a, b) => a - b);
	let longest = 1;
	let current = 1;

	for (let index = 1; index < sortedValues.length; index += 1) {
		if (sortedValues[index] === sortedValues[index - 1] + 1) {
			current += 1;
			longest = Math.max(longest, current);
		} else {
			current = 1;
		}
	}

	return longest;
}

export function makeMonthKey(year: number, month: number): string {
	return `${year}-${String(month).padStart(2, "0")}`;
}

export function makeMemberMonths(
	year: number,
	sightings: Sighting[],
): Array<{ month: string; sightings: number; uniqueBirds: number }> {
	return Array.from({ length: 12 }, (_, index) => {
		const month = makeMonthKey(year, index + 1);
		const monthSightings = sightings.filter(
			(sighting) => sighting.date.slice(0, 7) === month,
		);

		return {
			month,
			sightings: monthSightings.length,
			uniqueBirds: new Set(monthSightings.map(({ birdId }) => birdId)).size,
		};
	});
}

export function getPeakMonth(
	monthlyCounts: Array<{ month: string; sightings: number }>,
): string | null {
	const maxSightings = Math.max(
		...monthlyCounts.map(({ sightings }) => sightings),
	);
	if (maxSightings === 0) return null;
	return (
		monthlyCounts.find(({ sightings }) => sightings === maxSightings)?.month ??
		null
	);
}
