import type { Sighting } from "../types/sighting";
import type {
	ComputeGroupWrappedInput,
	GroupWrapped,
	GroupWrappedSummary,
	WrappedLeaderboardEntry,
} from "../types/wrapped";
import { computeGroupMetrics } from "./wrapped/group-summary";
import { buildMemberSummaries } from "./wrapped/member-summary";
import {
	compareText,
	parseDate,
	type WrappedMemberProfile,
} from "./wrapped/shared";

export function computeGroupWrapped(
	input: ComputeGroupWrappedInput,
): GroupWrapped {
	const {
		year,
		generatedAt,
		group,
		members,
		sightings,
		userStatsByYear,
		timeZone = "Europe/Helsinki",
	} = input;

	if (!Number.isInteger(year) || year < 1000 || year > 9999) {
		throw new RangeError("year must be an integer from 1000 through 9999");
	}

	const formatter = new Intl.DateTimeFormat("en-GB", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		hourCycle: "h23",
	});
	const memberIds = [...new Set(group.memberIds)].sort(compareText);
	const groupMemberIds = new Set(memberIds);
	const eligibleSightings = sightings
		.filter((sighting) => {
			const parsedDate = parseDate(sighting.date);
			return parsedDate?.year === year && groupMemberIds.has(sighting.userId);
		})
		.map((sighting) => {
			if (!Number.isFinite(sighting.createdAt)) {
				throw new TypeError(
					"Sighting createdAt must be a finite epoch timestamp",
				);
			}
			return sighting;
		});

	const profilesById = new Map<string, WrappedMemberProfile>();
	for (const member of [...members].sort(
		(left, right) =>
			compareText(left.id, right.id) ||
			compareText(left.displayName, right.displayName) ||
			compareText(left.photoURL ?? "", right.photoURL ?? ""),
	)) {
		if (!profilesById.has(member.id)) {
			profilesById.set(member.id, {
				id: member.id,
				displayName: member.displayName,
				photoURL: member.photoURL ?? null,
			});
		}
	}

	const sightingsByMember = new Map(
		memberIds.map((userId) => [userId, [] as Sighting[]]),
	);
	for (const sighting of eligibleSightings) {
		sightingsByMember.get(sighting.userId)?.push(sighting);
	}

	const groupMetrics = computeGroupMetrics(year, eligibleSightings);
	const wrappedMembers = buildMemberSummaries({
		year,
		formatter,
		memberIds,
		eligibleSightings,
		sightingsByMember,
		groupBirdMembers: groupMetrics.groupBirdMembers,
		activeMemberIds: groupMetrics.activeMemberIds,
		profilesById,
		totalSightings: groupMetrics.totalSightings,
		userStatsByYear,
	});
	const leaderboard: WrappedLeaderboardEntry[] = Object.values(wrappedMembers)
		.map((member) => ({
			userId: member.userId,
			displayName: member.displayName,
			photoURL: member.photoURL,
			totalSightings: member.totalSightings,
			uniqueBirds: member.uniqueBirds,
			groupFirstsCount: member.groupFirsts.count,
		}))
		.sort(
			(left, right) =>
				right.totalSightings - left.totalSightings ||
				right.uniqueBirds - left.uniqueBirds ||
				right.groupFirstsCount - left.groupFirstsCount ||
				compareText(left.userId, right.userId),
		);

	const groupWrapped: GroupWrappedSummary = {
		id: group.id,
		name: group.name,
		year,
		generatedAt,
		memberCount: memberIds.length,
		activeMemberCount: groupMetrics.activeMemberIds.size,
		totalSightings: groupMetrics.totalSightings,
		totalUniqueBirds: groupMetrics.totalUniqueBirds,
		monthlyCounts: groupMetrics.monthlyCounts,
		peakMonth: groupMetrics.peakMonth,
		busiestDay: groupMetrics.busiestDay,
		topSharedBirds: groupMetrics.topSharedBirds,
		leaderboard,
	};

	return {
		group: groupWrapped,
		members: wrappedMembers,
	};
}
