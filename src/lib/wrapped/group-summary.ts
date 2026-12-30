import type { Sighting } from "../../types/sighting";
import type {
	WrappedBusiestDay,
	WrappedGroupMonth,
	WrappedTopBird,
} from "../../types/wrapped";
import {
	compareText,
	type DayAggregate,
	getPeakMonth,
	makeMonthKey,
	TOP_BIRD_LIMIT,
} from "./shared";

export interface GroupMetrics {
	activeMemberIds: Set<string>;
	groupBirdMembers: Map<string, Set<string>>;
	totalSightings: number;
	totalUniqueBirds: number;
	monthlyCounts: WrappedGroupMonth[];
	peakMonth: string | null;
	busiestDay: WrappedBusiestDay | null;
	topSharedBirds: WrappedTopBird[];
}

export function computeGroupMetrics(
	year: number,
	sightings: Sighting[],
): GroupMetrics {
	const groupBirdMembers = new Map<string, Set<string>>();
	const activeMemberIds = new Set<string>();
	const groupDays = new Map<string, DayAggregate>();

	for (const sighting of sightings) {
		activeMemberIds.add(sighting.userId);

		let birdMembers = groupBirdMembers.get(sighting.birdId);
		if (!birdMembers) {
			birdMembers = new Set();
			groupBirdMembers.set(sighting.birdId, birdMembers);
		}
		birdMembers.add(sighting.userId);

		let day = groupDays.get(sighting.date);
		if (!day) {
			day = { sightings: [], memberIds: new Set(), birdIds: new Set() };
			groupDays.set(sighting.date, day);
		}
		day.sightings.push(sighting);
		day.memberIds.add(sighting.userId);
		day.birdIds.add(sighting.birdId);
	}

	const monthlyCounts: WrappedGroupMonth[] = Array.from(
		{ length: 12 },
		(_, index) => {
			const month = makeMonthKey(year, index + 1);
			const monthSightings = sightings.filter(
				(sighting) => sighting.date.slice(0, 7) === month,
			);
			return {
				month,
				sightings: monthSightings.length,
				uniqueBirds: new Set(monthSightings.map(({ birdId }) => birdId)).size,
				activeMembers: new Set(monthSightings.map(({ userId }) => userId)).size,
			};
		},
	);
	const totalSightings = sightings.length;
	const totalUniqueBirds = groupBirdMembers.size;
	const busiestDayEntry = [...groupDays.entries()].sort(
		([leftDate, left], [rightDate, right]) =>
			right.memberIds.size - left.memberIds.size ||
			right.sightings.length - left.sightings.length ||
			right.birdIds.size - left.birdIds.size ||
			compareText(leftDate, rightDate),
	)[0];
	const busiestDay: WrappedBusiestDay | null = busiestDayEntry
		? {
				date: busiestDayEntry[0],
				activeMemberCount: busiestDayEntry[1].memberIds.size,
				sightings: busiestDayEntry[1].sightings.length,
				uniqueBirds: busiestDayEntry[1].birdIds.size,
			}
		: null;
	const topSharedBirds: WrappedTopBird[] = [...groupBirdMembers]
		.map(([birdId, memberSet]) => ({
			birdId,
			memberCount: memberSet.size,
		}))
		.sort(
			(left, right) =>
				right.memberCount - left.memberCount ||
				compareText(left.birdId, right.birdId),
		)
		.slice(0, TOP_BIRD_LIMIT);

	return {
		activeMemberIds,
		groupBirdMembers,
		totalSightings,
		totalUniqueBirds,
		monthlyCounts,
		peakMonth: getPeakMonth(monthlyCounts),
		busiestDay,
		topSharedBirds,
	};
}
