import type {
	ComputeGroupWrappedInput,
	WrappedArchetype,
	WrappedMemberMonth,
} from "../../types/wrapped";
import { compareText, roundPercent } from "./shared";

interface MemberHistory {
	newInAppBirds: string[];
	prevYearUniqueBirds: number | null;
	vsPrevYearPct: number | null;
	hasPriorYearData: boolean;
}

export function getMemberHistory(
	userId: string,
	year: number,
	currentBirdIds: Set<string>,
	userStatsByYear: ComputeGroupWrappedInput["userStatsByYear"],
): MemberHistory {
	const userStats = userStatsByYear?.[userId] ?? {};
	const validHistory = Object.entries(userStats).filter(([monthKey]) =>
		/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey),
	);
	const priorEntries = validHistory.filter(
		([monthKey]) => Number(monthKey.slice(0, 4)) < year,
	);
	const priorBirdIds = new Set(priorEntries.flatMap(([, birdIds]) => birdIds));
	const previousYear = year - 1;
	const previousYearEntries = priorEntries.filter(
		([monthKey]) => Number(monthKey.slice(0, 4)) === previousYear,
	);
	const prevYearUniqueBirds =
		previousYearEntries.length > 0
			? new Set(previousYearEntries.flatMap(([, birdIds]) => birdIds)).size
			: null;

	return {
		newInAppBirds:
			priorEntries.length === 0
				? []
				: [...currentBirdIds]
						.filter((birdId) => !priorBirdIds.has(birdId))
						.sort(compareText),
		prevYearUniqueBirds,
		vsPrevYearPct:
			prevYearUniqueBirds === null || prevYearUniqueBirds === 0
				? null
				: roundPercent(
						currentBirdIds.size - prevYearUniqueBirds,
						prevYearUniqueBirds,
					),
		hasPriorYearData: priorEntries.length > 0,
	};
}

export function getArchetype(member: {
	groupFirstsCount: number;
	onlyYouBirdsCount: number;
	activeMonthsCount: number;
	longestDayStreak: number;
	monthlyCounts: WrappedMemberMonth[];
	weekendPct: number | null;
	weekendSightings: number;
	weekdaySightings: number;
}): WrappedArchetype {
	/*
	 * Precedence: year-round (10+ active months), rare finder (any only-you bird),
	 * pioneer (any group first), unique leading season, weekend-heavy (60%+),
	 * consistent (6+ active months or a 14-day streak), then the fallback.
	 * Spring wins seasonal ties with winter because it is checked first.
	 */
	if (member.activeMonthsCount >= 10) return "year_round_steady";
	if (member.onlyYouBirdsCount > 0) return "rare_finder";
	if (member.groupFirstsCount > 0) return "group_pioneer";

	const seasonalSightings = {
		spring: [3, 4, 5],
		summer: [6, 7, 8],
		autumn: [9, 10, 11],
		winter: [12, 1, 2],
	};
	const seasonalTotals = Object.fromEntries(
		Object.entries(seasonalSightings).map(([season, months]) => [
			season,
			member.monthlyCounts
				.filter(({ month }) => months.includes(Number(month.slice(5, 7))))
				.reduce((total, { sightings }) => total + sightings, 0),
		]),
	) as Record<keyof typeof seasonalSightings, number>;

	if (
		seasonalTotals.spring > 0 &&
		seasonalTotals.spring > seasonalTotals.summer &&
		seasonalTotals.spring > seasonalTotals.autumn &&
		seasonalTotals.spring > seasonalTotals.winter
	) {
		return "spring_herald";
	}
	if (
		seasonalTotals.winter > 0 &&
		seasonalTotals.winter > seasonalTotals.spring &&
		seasonalTotals.winter > seasonalTotals.summer &&
		seasonalTotals.winter > seasonalTotals.autumn
	) {
		return "winter_guardian";
	}
	if (
		member.weekendPct !== null &&
		member.weekendPct >= 60 &&
		member.weekendSightings > member.weekdaySightings
	) {
		return "weekend_wanderer";
	}
	if (member.activeMonthsCount >= 6 || member.longestDayStreak >= 14) {
		return "consistent_birder";
	}
	return "curious_explorer";
}
