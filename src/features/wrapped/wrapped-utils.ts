import type { BirdMap } from "../../types";
import type {
	GroupWrappedSummary,
	MemberWrapped,
	WrappedArchetype,
} from "../../types/wrapped";

export type WrappedCardId =
	| "intro"
	| "bookends"
	| "monthly"
	| "super-day"
	| "regulars"
	| "year-over-year"
	| "group-firsts"
	| "only-you"
	| "logging"
	| "group"
	| "quiz"
	| "closing";

export interface WrappedQuizQuestion {
	birdId: string;
	date: string;
	options: string[];
}

export function buildWrappedCards(
	member: MemberWrapped,
	group: GroupWrappedSummary,
	quiz: WrappedQuizQuestion[],
): WrappedCardId[] {
	const cards: WrappedCardId[] = ["intro"];
	if (member.totalSightings > 0) {
		if (member.firstSighting || member.lastSighting) cards.push("bookends");
		if (member.monthlyCounts.some(({ sightings }) => sightings > 0))
			cards.push("monthly");
		if (
			member.superDay ||
			member.longestDayStreak > 0 ||
			member.weekendPct !== null
		)
			cards.push("super-day");
		if (member.mostLoggedBirds.length || member.mostConsistentBirds.length)
			cards.push("regulars");
		if (member.hasPriorYearData) cards.push("year-over-year");
		if (member.groupFirsts.count > 0) cards.push("group-firsts");
		if (member.onlyYouBirds.length > 0) cards.push("only-you");
		if (
			member.sameDayLoggingPct !== null ||
			member.medianLoggingLagDays !== null ||
			member.maxLoggingLag !== null ||
			member.peakLoggingHour !== null
		)
			cards.push("logging");
	}

	if (
		group.busiestDay ||
		group.topSharedBirds.length ||
		group.leaderboard.length ||
		member.buddy ||
		member.missedGroupFavorite
	)
		cards.push("group");
	if (quiz.length > 0) cards.push("quiz");
	cards.push("closing");
	return cards;
}

function hashSeed(value: string): number {
	let hash = 2166136261;
	for (const character of value) {
		hash ^= character.charCodeAt(0);
		hash = Math.imul(hash, 16777619);
	}
	return hash >>> 0;
}

function seededRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state += 0x6d2b79f5;
		let value = state;
		value = Math.imul(value ^ (value >>> 15), value | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

function shuffle<T>(values: T[], random: () => number): T[] {
	const result = [...values];
	for (let index = result.length - 1; index > 0; index -= 1) {
		const swapIndex = Math.floor(random() * (index + 1));
		[result[index], result[swapIndex]] = [result[swapIndex], result[index]];
	}
	return result;
}

export function buildQuizQuestions(
	member: MemberWrapped,
	birds: BirdMap,
	groupId: string,
	year: number,
	userId: string,
): WrappedQuizQuestion[] {
	const allBirdIds = Object.keys(member.firstSeenByBird).sort();
	const imageBirdIds = allBirdIds.filter((birdId) => birds[birdId]?.imageUrl);
	if (imageBirdIds.length < 4) return [];

	const random = seededRandom(hashSeed(`${groupId}:${userId}:${year}`));
	const shuffledImages = shuffle(imageBirdIds, random);
	const questionCount = Math.min(3, shuffledImages.length);
	return shuffledImages.slice(0, questionCount).map((birdId) => {
		const decoys = shuffle(
			allBirdIds.filter((candidate) => candidate !== birdId),
			random,
		).slice(0, 3);
		const options = shuffle([birdId, ...decoys], random);
		return {
			birdId,
			date: member.firstSeenByBird[birdId],
			options,
		};
	});
}

export function formatPercent(value: number | null): string {
	return value === null ? "—" : `${Math.round(value)}%`;
}

export function formatNumber(value: number | null, digits = 1): string {
	if (value === null || !Number.isFinite(value)) return "—";
	return new Intl.NumberFormat(undefined, {
		maximumFractionDigits: digits,
	}).format(value);
}

export function formatDate(date: string, locale: string): string {
	const parsed = new Date(`${date}T12:00:00`);
	if (Number.isNaN(parsed.getTime())) return date;
	return new Intl.DateTimeFormat(locale, {
		year: "numeric",
		month: "long",
		day: "numeric",
	}).format(parsed);
}

export function formatMonth(month: string, locale: string): string {
	const parsed = new Date(`${month}-01T12:00:00`);
	if (Number.isNaN(parsed.getTime())) return month;
	return new Intl.DateTimeFormat(locale, { month: "short" }).format(parsed);
}

export function formatHour(hour: number | null): string {
	return hour === null ? "—" : `${String(hour).padStart(2, "0")}:00`;
}

export function birdDisplayName(
	birdId: string,
	translate: (key: string) => string,
	fallback: string,
): string {
	const translation = translate(`birds.${birdId}`);
	return translation === `birds.${birdId}` || translation === birdId
		? fallback
		: translation;
}

export const archetypeKeys: Record<WrappedArchetype, string> = {
	spring_herald: "springHerald",
	winter_guardian: "winterGuardian",
	year_round_steady: "yearRoundSteady",
	group_pioneer: "groupPioneer",
	rare_finder: "rareFinder",
	weekend_wanderer: "weekendWanderer",
	consistent_birder: "consistentBirder",
	curious_explorer: "curiousExplorer",
};
