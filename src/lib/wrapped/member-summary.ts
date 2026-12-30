import type { Sighting } from "../../types/sighting";
import type {
	ComputeGroupWrappedInput,
	MemberWrapped,
	WrappedConsistentBird,
	WrappedGroupFirsts,
	WrappedLoggedBird,
	WrappedSuperDay,
} from "../../types/wrapped";
import {
	getBuddy,
	getGroupFirsts,
	getMissedGroupFavorite,
} from "./group-dynamics";
import { getArchetype, getMemberHistory } from "./member-history";
import {
	compareSightings,
	compareText,
	type DayAggregate,
	getLoggingParts,
	getPeakMonth,
	longestConsecutiveStreak,
	makeMemberMonths,
	parseDate,
	roundPercent,
	TOP_BIRD_LIMIT,
	type WrappedMemberProfile,
} from "./shared";

interface BuildMemberSummariesInput {
	year: number;
	formatter: Intl.DateTimeFormat;
	memberIds: string[];
	eligibleSightings: Sighting[];
	sightingsByMember: Map<string, Sighting[]>;
	groupBirdMembers: Map<string, Set<string>>;
	activeMemberIds: Set<string>;
	profilesById: Map<string, WrappedMemberProfile>;
	totalSightings: number;
	userStatsByYear: ComputeGroupWrappedInput["userStatsByYear"];
}

export function buildMemberSummaries({
	year,
	formatter,
	memberIds,
	eligibleSightings,
	sightingsByMember,
	groupBirdMembers,
	activeMemberIds,
	profilesById,
	totalSightings,
	userStatsByYear,
}: BuildMemberSummariesInput): Record<string, MemberWrapped> {
	const { firstsByMember, closestWinByMember } = getGroupFirsts(
		eligibleSightings,
		memberIds,
	);
	const dateBirdsByMember = new Map<string, Set<string>>();
	const activeDatesByMember = new Map<string, Set<string>>();
	for (const userId of memberIds) {
		dateBirdsByMember.set(userId, new Set());
		activeDatesByMember.set(userId, new Set());
	}
	for (const sighting of eligibleSightings) {
		dateBirdsByMember
			.get(sighting.userId)
			?.add(JSON.stringify([sighting.date, sighting.birdId]));
		activeDatesByMember.get(sighting.userId)?.add(sighting.date);
	}

	const wrappedMemberEntries: Array<[string, MemberWrapped]> = [];
	for (const userId of memberIds) {
		const memberSightings = [...(sightingsByMember.get(userId) ?? [])].sort(
			compareSightings,
		);
		const profile = profilesById.get(userId);
		const displayName = profile?.displayName ?? "Anonymous";
		const photoURL = profile?.photoURL ?? null;
		const birdCounts = new Map<string, number>();
		const birdMonths = new Map<string, Set<string>>();
		const birdFirstSeen = new Map<string, string>();
		const memberDays = new Map<string, DayAggregate>();
		let weekdaySightings = 0;
		let weekendSightings = 0;

		for (const sighting of memberSightings) {
			const dateParts = parseDate(sighting.date);
			if (!dateParts) continue;

			birdCounts.set(
				sighting.birdId,
				(birdCounts.get(sighting.birdId) ?? 0) + 1,
			);
			let months = birdMonths.get(sighting.birdId);
			if (!months) {
				months = new Set();
				birdMonths.set(sighting.birdId, months);
			}
			months.add(sighting.date.slice(0, 7));

			if (!birdFirstSeen.has(sighting.birdId)) {
				birdFirstSeen.set(sighting.birdId, sighting.date);
			}

			const isWeekend = dateParts.weekday === 0 || dateParts.weekday === 6;
			if (isWeekend) weekendSightings += 1;
			else weekdaySightings += 1;

			let day = memberDays.get(sighting.date);
			if (!day) {
				day = { sightings: [], memberIds: new Set(), birdIds: new Set() };
				memberDays.set(sighting.date, day);
			}
			day.sightings.push(sighting);
			day.memberIds.add(userId);
			day.birdIds.add(sighting.birdId);
		}

		const uniqueBirdIds = new Set(birdCounts.keys());
		const monthlyCounts = makeMemberMonths(year, memberSightings);
		const activeMonthNumbers = monthlyCounts
			.filter(({ sightings: count }) => count > 0)
			.map(({ month }) => Number(month.slice(5, 7)));
		const activeDayNumbers = [...memberDays.keys()].flatMap((date) => {
			const dateParts = parseDate(date);
			return dateParts ? [dateParts.dayNumber] : [];
		});
		const memberDayEntries = [...memberDays.entries()].sort(
			([leftDate, left], [rightDate, right]) =>
				right.birdIds.size - left.birdIds.size ||
				right.sightings.length - left.sightings.length ||
				compareText(leftDate, rightDate),
		);
		const superDayEntry = memberDayEntries[0];
		const superDay: WrappedSuperDay | null = superDayEntry
			? {
					date: superDayEntry[0],
					uniqueBirds: superDayEntry[1].birdIds.size,
					sightings: superDayEntry[1].sightings.length,
					birdIds: [...superDayEntry[1].birdIds].sort(compareText),
				}
			: null;
		const mostLoggedBirds: WrappedLoggedBird[] = [...birdCounts]
			.map(([birdId, count]) => ({ birdId, count }))
			.sort(
				(left, right) =>
					right.count - left.count || compareText(left.birdId, right.birdId),
			)
			.slice(0, TOP_BIRD_LIMIT);
		const mostConsistentBirds: WrappedConsistentBird[] = [...birdMonths]
			.map(([birdId, months]) => ({ birdId, monthsCount: months.size }))
			.sort(
				(left, right) =>
					right.monthsCount - left.monthsCount ||
					compareText(left.birdId, right.birdId),
			)
			.slice(0, TOP_BIRD_LIMIT);
		const firstSeenByBird = Object.fromEntries(
			[...birdFirstSeen].sort(([left], [right]) => compareText(left, right)),
		);
		const memberHistory = getMemberHistory(
			userId,
			year,
			uniqueBirdIds,
			userStatsByYear,
		);
		const memberLogging = memberSightings.map((sighting) => ({
			sighting,
			logging: getLoggingParts(formatter, sighting.createdAt),
		}));
		const sameDayLoggingCount = memberLogging.filter(
			({ sighting, logging }) => sighting.date === logging.date,
		).length;
		const loggingLags = memberLogging.map(({ sighting, logging }) => ({
			birdId: sighting.birdId,
			date: sighting.date,
			lagDays: Math.max(
				0,
				logging.dayNumber -
					(parseDate(sighting.date)?.dayNumber ?? logging.dayNumber),
			),
			createdAt: sighting.createdAt,
		}));
		const sortedLags = loggingLags
			.map(({ lagDays }) => lagDays)
			.sort((left, right) => left - right);
		const middleIndex = Math.floor(sortedLags.length / 2);
		const medianLoggingLagDays =
			sortedLags.length === 0
				? null
				: sortedLags.length % 2 === 1
					? sortedLags[middleIndex]
					: Math.round(
							(sortedLags[middleIndex - 1] + sortedLags[middleIndex]) / 2,
						);
		const maxLoggingLagEntry = [...loggingLags].sort(
			(left, right) =>
				right.lagDays - left.lagDays ||
				compareText(left.date, right.date) ||
				compareText(left.birdId, right.birdId) ||
				left.createdAt - right.createdAt,
		)[0];
		const peakLoggingHourEntry = [
			...memberLogging.reduce((counts, { logging }) => {
				counts.set(logging.hour, (counts.get(logging.hour) ?? 0) + 1);
				return counts;
			}, new Map<number, number>()),
		].sort(
			([leftHour, leftCount], [rightHour, rightCount]) =>
				rightCount - leftCount || leftHour - rightHour,
		)[0];
		const memberFirsts = firstsByMember.get(userId) ?? [];
		const groupFirstsCount = memberFirsts.length;
		const lastSighting = memberSightings.at(-1);
		const onlyYouBirds = [...groupBirdMembers]
			.filter(([, memberSet]) => memberSet.size === 1 && memberSet.has(userId))
			.map(([birdId]) => birdId)
			.sort(compareText);
		const historyArchetype = {
			groupFirstsCount,
			onlyYouBirdsCount: onlyYouBirds.length,
			activeMonthsCount: activeMonthNumbers.length,
			longestDayStreak: longestConsecutiveStreak(activeDayNumbers),
			monthlyCounts,
			weekendPct:
				memberSightings.length === 0
					? null
					: roundPercent(weekendSightings, memberSightings.length),
			weekendSightings,
			weekdaySightings,
		};
		const wrappedMember: MemberWrapped = {
			userId,
			displayName,
			photoURL,
			totalSightings: memberSightings.length,
			uniqueBirds: uniqueBirdIds.size,
			avgSightingsPerBird:
				uniqueBirdIds.size === 0
					? null
					: Math.round((memberSightings.length / uniqueBirdIds.size) * 10) / 10,
			firstSighting: memberSightings[0]
				? {
						birdId: memberSightings[0].birdId,
						date: memberSightings[0].date,
					}
				: null,
			lastSighting: lastSighting
				? {
						birdId: lastSighting.birdId,
						date: lastSighting.date,
					}
				: null,
			monthlyCounts,
			peakMonth: getPeakMonth(monthlyCounts),
			quietestActiveMonth:
				monthlyCounts
					.filter(({ sightings: count }) => count > 0)
					.sort(
						(left, right) =>
							left.sightings - right.sightings ||
							compareText(left.month, right.month),
					)[0]?.month ?? null,
			activeMonthsCount: activeMonthNumbers.length,
			longestMonthStreak: longestConsecutiveStreak(
				activeMonthNumbers.map((month) => month - 1),
			),
			longestDayStreak: historyArchetype.longestDayStreak,
			weekdaySightings,
			weekendSightings,
			weekendPct: historyArchetype.weekendPct,
			superDay,
			mostLoggedBirds,
			mostConsistentBirds,
			firstSeenByBird,
			...memberHistory,
			shareOfGroupSightingsPct:
				totalSightings === 0
					? null
					: roundPercent(memberSightings.length, totalSightings),
			onlyYouBirds,
			groupFirsts: {
				count: groupFirstsCount,
				birds: memberFirsts.map(({ birdId, date, daysAheadOfSecond }) => ({
					birdId,
					date,
					daysAheadOfSecond,
				})),
			} satisfies WrappedGroupFirsts,
			closestWin: closestWinByMember.get(userId) ?? null,
			missedGroupFavorite: getMissedGroupFavorite(userId, groupBirdMembers),
			buddy: getBuddy(
				userId,
				activeMemberIds,
				dateBirdsByMember,
				activeDatesByMember,
				profilesById,
			),
			sameDayLoggingPct:
				memberSightings.length === 0
					? null
					: roundPercent(sameDayLoggingCount, memberSightings.length),
			medianLoggingLagDays,
			maxLoggingLag: maxLoggingLagEntry
				? {
						birdId: maxLoggingLagEntry.birdId,
						date: maxLoggingLagEntry.date,
						lagDays: maxLoggingLagEntry.lagDays,
					}
				: null,
			peakLoggingHour: peakLoggingHourEntry?.[0] ?? null,
			archetype: getArchetype(historyArchetype),
		};

		wrappedMemberEntries.push([userId, wrappedMember]);
	}

	return Object.fromEntries(wrappedMemberEntries);
}
