import type { Sighting } from "../../types/sighting";
import type {
	WrappedBuddy,
	WrappedClosestWin,
	WrappedGroupFirst,
	WrappedMissedGroupFavorite,
} from "../../types/wrapped";
import {
	compareSightings,
	compareText,
	parseDate,
	type WrappedMemberProfile,
} from "./shared";

export type MemberGroupFirst = WrappedGroupFirst & { createdAt: number };

export function getGroupFirsts(
	sightings: Sighting[],
	memberIds: string[],
): {
	firstsByMember: Map<string, MemberGroupFirst[]>;
	closestWinByMember: Map<string, WrappedClosestWin>;
} {
	const firstSightingsByBird = new Map<string, Map<string, Sighting>>();
	const sightingsByBird = new Map<string, Sighting[]>();

	for (const sighting of [...sightings].sort(compareSightings)) {
		const birdSightings = sightingsByBird.get(sighting.birdId) ?? [];
		birdSightings.push(sighting);
		sightingsByBird.set(sighting.birdId, birdSightings);

		let firstByMember = firstSightingsByBird.get(sighting.birdId);
		if (!firstByMember) {
			firstByMember = new Map();
			firstSightingsByBird.set(sighting.birdId, firstByMember);
		}
		if (!firstByMember.has(sighting.userId)) {
			firstByMember.set(sighting.userId, sighting);
		}
	}

	const firstsByMember = new Map<string, MemberGroupFirst[]>(
		memberIds.map((userId) => [userId, []]),
	);
	const closestWinByMember = new Map<string, WrappedClosestWin>();

	for (const [birdId, firstByMember] of firstSightingsByBird) {
		const memberFirsts = [...firstByMember.values()].sort(compareSightings);
		const winner = memberFirsts[0];
		if (!winner) continue;

		const second = memberFirsts[1];
		const winnerDate = parseDate(winner.date);
		const secondDate = second ? parseDate(second.date) : null;
		const groupFirst: MemberGroupFirst = {
			birdId,
			date: winner.date,
			daysAheadOfSecond:
				winnerDate && secondDate
					? secondDate.dayNumber - winnerDate.dayNumber
					: null,
			createdAt: winner.createdAt,
		};
		firstsByMember.get(winner.userId)?.push(groupFirst);

		for (const other of sightingsByBird.get(birdId) ?? []) {
			if (
				other.userId === winner.userId ||
				other.createdAt < winner.createdAt
			) {
				continue;
			}

			const candidate: WrappedClosestWin = {
				birdId,
				date: winner.date,
				otherUserId: other.userId,
				gapMs: other.createdAt - winner.createdAt,
			};
			const existing = closestWinByMember.get(winner.userId);
			if (
				!existing ||
				candidate.gapMs < existing.gapMs ||
				(candidate.gapMs === existing.gapMs &&
					(compareText(candidate.birdId, existing.birdId) ||
						compareText(candidate.otherUserId, existing.otherUserId)) < 0)
			) {
				closestWinByMember.set(winner.userId, candidate);
			}
		}
	}

	for (const firsts of firstsByMember.values()) {
		firsts.sort(
			(left, right) =>
				compareText(left.date, right.date) ||
				left.createdAt - right.createdAt ||
				compareText(left.birdId, right.birdId),
		);
	}

	return { firstsByMember, closestWinByMember };
}

export function getMissedGroupFavorite(
	userId: string,
	groupBirdMembers: Map<string, Set<string>>,
): WrappedMissedGroupFavorite | null {
	const candidates = [...groupBirdMembers]
		.filter(([, members]) => !members.has(userId))
		.map(([birdId, members]) => ({ birdId, memberCount: members.size }))
		.sort(
			(left, right) =>
				right.memberCount - left.memberCount ||
				compareText(left.birdId, right.birdId),
		);
	return candidates[0] ?? null;
}

export function getBuddy(
	userId: string,
	activeMemberIds: Set<string>,
	dateBirdsByMember: Map<string, Set<string>>,
	activeDatesByMember: Map<string, Set<string>>,
	profilesById: Map<string, WrappedMemberProfile>,
): WrappedBuddy | null {
	if (activeMemberIds.size < 2) return null;

	const ownDateBirds = dateBirdsByMember.get(userId) ?? new Set<string>();
	const ownActiveDates = activeDatesByMember.get(userId) ?? new Set<string>();
	const candidates = [...activeMemberIds]
		.filter((candidateId) => candidateId !== userId)
		.map((candidateId) => {
			const candidateDateBirds =
				dateBirdsByMember.get(candidateId) ?? new Set<string>();
			const candidateActiveDates =
				activeDatesByMember.get(candidateId) ?? new Set<string>();
			const sharedDateBirdMatches = [...ownDateBirds].filter((key) =>
				candidateDateBirds.has(key),
			).length;
			const sharedActiveDays = [...ownActiveDates].filter((date) =>
				candidateActiveDates.has(date),
			).length;
			return { candidateId, sharedDateBirdMatches, sharedActiveDays };
		})
		.sort(
			(left, right) =>
				right.sharedDateBirdMatches - left.sharedDateBirdMatches ||
				right.sharedActiveDays - left.sharedActiveDays ||
				compareText(left.candidateId, right.candidateId),
		);

	const best = candidates[0];
	if (!best) return null;

	const profile = profilesById.get(best.candidateId);
	return {
		userId: best.candidateId,
		displayName: profile?.displayName ?? "Anonymous",
		photoURL: profile?.photoURL ?? null,
		sharedDateBirdMatches: best.sharedDateBirdMatches,
		sharedActiveDays: best.sharedActiveDays,
	};
}
