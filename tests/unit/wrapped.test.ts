import { describe, expect, it } from "vitest";
import { computeGroupWrapped } from "../../src/lib/wrapped";
import type { Sighting } from "../../src/types/sighting";
import type { ComputeGroupWrappedInput } from "../../src/types/wrapped";

const epoch = (value: string): number => Date.parse(value);

const makeSighting = (
	userId: string,
	birdId: string,
	date: string,
	createdAt: string,
): Sighting => ({
	userId,
	birdId,
	date,
	createdAt: epoch(createdAt),
});

const makeInput = (
	overrides: Partial<ComputeGroupWrappedInput> = {},
): ComputeGroupWrappedInput => ({
	year: 2025,
	generatedAt: "2025-12-31T12:00:00.000Z",
	group: {
		id: "group-1",
		name: "Bird Friends",
		memberIds: ["member-a", "member-b", "member-idle"],
		createdAt: 1,
	},
	members: [
		{ id: "member-a", displayName: "A", photoURL: null },
		{ id: "member-b", displayName: "B", photoURL: null },
		{ id: "member-idle", displayName: "Idle", photoURL: null },
	],
	sightings: [],
	...overrides,
});

describe("computeGroupWrapped", () => {
	it("summarizes only group-member sightings from the requested year", () => {
		const group = { ...makeInput().group, joinCode: "private-join-code" };
		const members = makeInput().members.map((member) => ({
			...member,
			email: `${member.id}@example.com`,
		}));
		const input = makeInput({
			group,
			members,
			sightings: [
				{
					...makeSighting(
						"member-a",
						"bird-star",
						"2025-01-02",
						"2025-01-02T08:00:00Z",
					),
					notes: "private sighting notes",
				},
				makeSighting(
					"member-a",
					"bird-star",
					"2025-01-02",
					"2025-01-02T09:00:00Z",
				),
				makeSighting(
					"member-b",
					"bird-star",
					"2025-01-02",
					"2025-01-02T09:30:00Z",
				),
				makeSighting(
					"member-b",
					"bird-star",
					"2025-01-03",
					"2025-01-02T08:30:00Z",
				),
				makeSighting(
					"member-a",
					"bird-owl",
					"2025-01-03",
					"2025-01-03T10:00:00Z",
				),
				makeSighting(
					"member-b",
					"bird-star",
					"2025-01-03",
					"2025-01-03T11:00:00Z",
				),
				makeSighting(
					"member-b",
					"bird-fin",
					"2025-01-03",
					"2025-01-03T12:00:00Z",
				),
				makeSighting(
					"member-b",
					"bird-owl",
					"2025-01-03",
					"2025-01-03T13:00:00Z",
				),
				makeSighting(
					"outsider",
					"bird-hidden",
					"2025-01-03",
					"2025-01-03T14:00:00Z",
				),
				makeSighting(
					"member-a",
					"bird-old",
					"2024-12-31",
					"2025-01-01T00:00:00Z",
				),
				makeSighting(
					"member-a",
					"bird-future",
					"2026-01-01",
					"2026-01-01T00:00:00Z",
				),
			],
			userStatsByYear: {
				"member-a": {
					"2023-02": ["bird-star", "bird-history"],
					"2024-12": ["bird-star", "bird-history"],
				},
				"member-b": {
					"2023-03": ["bird-history"],
					"2025-01": ["bird-fin"],
				},
			},
		});

		const result = computeGroupWrapped(input);
		const memberA = result.members["member-a"];
		const memberB = result.members["member-b"];

		expect(result.group).toMatchObject({
			id: "group-1",
			name: "Bird Friends",
			year: 2025,
			generatedAt: "2025-12-31T12:00:00.000Z",
			memberCount: 3,
			activeMemberCount: 2,
			totalSightings: 8,
			totalUniqueBirds: 3,
			peakMonth: "2025-01",
			busiestDay: {
				date: "2025-01-03",
				activeMemberCount: 2,
				sightings: 5,
				uniqueBirds: 3,
			},
			topSharedBirds: [
				{ birdId: "bird-owl", memberCount: 2 },
				{ birdId: "bird-star", memberCount: 2 },
				{ birdId: "bird-fin", memberCount: 1 },
			],
		});
		expect(result.group.monthlyCounts).toHaveLength(12);
		expect(result.group.monthlyCounts[0]).toEqual({
			month: "2025-01",
			sightings: 8,
			uniqueBirds: 3,
			activeMembers: 2,
		});
		expect(result.group.monthlyCounts[11]).toEqual({
			month: "2025-12",
			sightings: 0,
			uniqueBirds: 0,
			activeMembers: 0,
		});
		expect(result.group.leaderboard.map(({ userId }) => userId)).toEqual([
			"member-b",
			"member-a",
			"member-idle",
		]);

		expect(memberA).toMatchObject({
			totalSightings: 3,
			uniqueBirds: 2,
			avgSightingsPerBird: 1.5,
			firstSighting: { birdId: "bird-star", date: "2025-01-02" },
			lastSighting: { birdId: "bird-owl", date: "2025-01-03" },
			groupFirsts: {
				count: 2,
				birds: [
					{ birdId: "bird-star", date: "2025-01-02", daysAheadOfSecond: 0 },
					{ birdId: "bird-owl", date: "2025-01-03", daysAheadOfSecond: 0 },
				],
			},
			closestWin: {
				birdId: "bird-star",
				date: "2025-01-02",
				otherUserId: "member-b",
				gapMs: 30 * 60 * 1000,
			},
			onlyYouBirds: [],
			newInAppBirds: ["bird-owl"],
			prevYearUniqueBirds: 2,
			vsPrevYearPct: 0,
			hasPriorYearData: true,
			buddy: {
				userId: "member-b",
				sharedDateBirdMatches: 2,
				sharedActiveDays: 2,
			},
			archetype: "group_pioneer",
		});
		expect(memberA.firstSeenByBird).toEqual({
			"bird-owl": "2025-01-03",
			"bird-star": "2025-01-02",
		});
		expect(memberA.missedGroupFavorite).toEqual({
			birdId: "bird-fin",
			memberCount: 1,
		});
		expect(memberB.groupFirsts).toMatchObject({
			count: 1,
			birds: [{ birdId: "bird-fin", daysAheadOfSecond: null }],
		});
		expect(memberB.onlyYouBirds).toEqual(["bird-fin"]);
		expect(memberB.archetype).toBe("rare_finder");

		expect(result.members["member-idle"]).toMatchObject({
			totalSightings: 0,
			uniqueBirds: 0,
			firstSighting: null,
			lastSighting: null,
			peakMonth: null,
			quietestActiveMonth: null,
			groupFirsts: { count: 0, birds: [] },
			buddy: {
				userId: "member-a",
				sharedDateBirdMatches: 0,
				sharedActiveDays: 0,
			},
		});

		const serialized = JSON.stringify(result);
		expect(serialized).not.toContain("email");
		expect(serialized).not.toContain("joinCode");
		expect(serialized).not.toContain("private-join-code");
		expect(serialized).not.toContain("private sighting notes");
		expect(Object.keys(result)).toEqual(["group", "members"]);
		expect(computeGroupWrapped(input)).toEqual(result);
	});

	it("calculates rhythm and logging metrics with the Helsinki time zone", () => {
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "solo",
					name: "Solo",
					memberIds: ["member-a"],
					createdAt: 1,
				},
				members: [{ id: "member-a", displayName: "A", photoURL: null }],
				sightings: [
					makeSighting(
						"member-a",
						"bird-delayed",
						"2025-03-01",
						"2025-03-02T01:00:00Z",
					),
					makeSighting(
						"member-a",
						"bird-same-day",
						"2025-03-02",
						"2025-03-01T22:00:00Z",
					),
					makeSighting(
						"member-a",
						"bird-future-dated",
						"2025-03-03",
						"2025-03-01T22:00:00Z",
					),
				],
			}),
		);
		const member = result.members["member-a"];

		expect(member).toMatchObject({
			longestDayStreak: 3,
			weekdaySightings: 1,
			weekendSightings: 2,
			weekendPct: 66.7,
			newInAppBirds: [],
			hasPriorYearData: false,
			sameDayLoggingPct: 33.3,
			medianLoggingLagDays: 0,
			maxLoggingLag: {
				birdId: "bird-delayed",
				date: "2025-03-01",
				lagDays: 1,
			},
			peakLoggingHour: 0,
			superDay: {
				date: "2025-03-01",
				uniqueBirds: 1,
				sightings: 1,
				birdIds: ["bird-delayed"],
			},
			buddy: null,
		});
	});

	it("uses the requested time zone when deriving the logging date and hour", () => {
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "solo",
					name: "Solo",
					memberIds: ["member-a"],
					createdAt: 1,
				},
				members: [{ id: "member-a", displayName: "A", photoURL: null }],
				sightings: [
					makeSighting(
						"member-a",
						"bird-west",
						"2025-03-02",
						"2025-03-02T01:00:00Z",
					),
				],
				timeZone: "America/Los_Angeles",
			}),
		);

		expect(result.members["member-a"]).toMatchObject({
			sameDayLoggingPct: 0,
			medianLoggingLagDays: 0,
			peakLoggingHour: 17,
			weekendSightings: 1,
		});
	});

	it("returns explicit nulls and twelve empty months when there are no sightings", () => {
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "solo",
					name: "Solo",
					memberIds: ["member-a"],
					createdAt: 1,
				},
				members: [{ id: "member-a", displayName: "A", photoURL: null }],
			}),
		);
		const member = result.members["member-a"];

		expect(result.group).toMatchObject({
			memberCount: 1,
			activeMemberCount: 0,
			totalSightings: 0,
			totalUniqueBirds: 0,
			peakMonth: null,
			busiestDay: null,
			topSharedBirds: [],
		});
		expect(result.group.monthlyCounts).toHaveLength(12);
		expect(
			result.group.monthlyCounts.every(({ sightings }) => sightings === 0),
		).toBe(true);
		expect(member).toMatchObject({
			totalSightings: 0,
			uniqueBirds: 0,
			avgSightingsPerBird: null,
			firstSighting: null,
			lastSighting: null,
			peakMonth: null,
			quietestActiveMonth: null,
			activeMonthsCount: 0,
			longestMonthStreak: 0,
			longestDayStreak: 0,
			weekendPct: null,
			superDay: null,
			newInAppBirds: [],
			prevYearUniqueBirds: null,
			vsPrevYearPct: null,
			hasPriorYearData: false,
			shareOfGroupSightingsPct: null,
			groupFirsts: { count: 0, birds: [] },
			closestWin: null,
			missedGroupFavorite: null,
			buddy: null,
			sameDayLoggingPct: null,
			medianLoggingLagDays: null,
			maxLoggingLag: null,
			peakLoggingHour: null,
			archetype: "curious_explorer",
		});
		expect(member.monthlyCounts).toHaveLength(12);
	});

	it("compares only with history before the requested year", () => {
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "pair",
					name: "Pair",
					memberIds: ["member-a", "member-b"],
					createdAt: 1,
				},
				members: [
					{ id: "member-a", displayName: "A", photoURL: null },
					{ id: "member-b", displayName: "B", photoURL: null },
				],
				sightings: [
					makeSighting(
						"member-a",
						"bird-current",
						"2025-01-01",
						"2025-01-01T10:00:00Z",
					),
					makeSighting(
						"member-b",
						"bird-other",
						"2025-01-01",
						"2025-01-01T11:00:00Z",
					),
				],
				userStatsByYear: {
					"member-a": {
						"2023-01": ["bird-old"],
						"2025-01": ["bird-current"],
						"2026-01": ["bird-future"],
					},
					"member-b": {
						"2024-01": [],
					},
				},
			}),
		);

		expect(result.members["member-a"]).toMatchObject({
			newInAppBirds: ["bird-current"],
			prevYearUniqueBirds: null,
			vsPrevYearPct: null,
			hasPriorYearData: true,
		});
		expect(result.members["member-b"]).toMatchObject({
			newInAppBirds: ["bird-other"],
			prevYearUniqueBirds: 0,
			vsPrevYearPct: null,
			hasPriorYearData: true,
		});
	});

	it("uses a unique leading season for the archetype after group specialties", () => {
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "seasonal",
					name: "Seasonal",
					memberIds: ["member-a", "member-b"],
					createdAt: 1,
				},
				members: [
					{ id: "member-a", displayName: "A", photoURL: null },
					{ id: "member-b", displayName: "B", photoURL: null },
				],
				sightings: [
					makeSighting(
						"member-a",
						"bird-common",
						"2025-03-01",
						"2025-03-01T10:00:00Z",
					),
					makeSighting(
						"member-b",
						"bird-common",
						"2025-03-02",
						"2025-03-02T10:00:00Z",
					),
					makeSighting(
						"member-b",
						"bird-common",
						"2025-04-02",
						"2025-04-02T10:00:00Z",
					),
					makeSighting(
						"member-b",
						"bird-common",
						"2025-05-02",
						"2025-05-02T10:00:00Z",
					),
				],
			}),
		);

		expect(result.members["member-b"]).toMatchObject({
			groupFirsts: { count: 0, birds: [] },
			onlyYouBirds: [],
			archetype: "spring_herald",
		});
	});

	it("rounds even-sample median lags and clamps future-dated entries", () => {
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "solo",
					name: "Solo",
					memberIds: ["member-a"],
					createdAt: 1,
				},
				members: [{ id: "member-a", displayName: "A", photoURL: null }],
				sightings: [
					makeSighting(
						"member-a",
						"bird-zero",
						"2025-04-01",
						"2025-04-01T10:00:00Z",
					),
					makeSighting(
						"member-a",
						"bird-one",
						"2025-04-01",
						"2025-04-02T01:00:00Z",
					),
					makeSighting(
						"member-a",
						"bird-two",
						"2025-04-01",
						"2025-04-03T01:00:00Z",
					),
					makeSighting(
						"member-a",
						"bird-negative",
						"2025-04-03",
						"2025-04-02T10:00:00Z",
					),
				],
			}),
		);

		expect(result.members["member-a"].medianLoggingLagDays).toBe(1);
		expect(result.members["member-a"].maxLoggingLag).toEqual({
			birdId: "bird-two",
			date: "2025-04-01",
			lagDays: 2,
		});
	});

	it("caps bird highlights and uses stable month ties", () => {
		const sightings = Array.from({ length: 7 }, (_, index) => {
			const birdId = `bird-${index}`;
			return makeSighting(
				"member-a",
				birdId,
				"2025-01-15",
				"2025-01-15T10:00:00Z",
			);
		});
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "solo",
					name: "Solo",
					memberIds: ["member-a"],
					createdAt: 1,
				},
				members: [{ id: "member-a", displayName: "A", photoURL: null }],
				sightings,
			}),
		);
		const member = result.members["member-a"];

		expect(result.group.peakMonth).toBe("2025-01");
		expect(result.group.topSharedBirds.map(({ birdId }) => birdId)).toEqual([
			"bird-0",
			"bird-1",
			"bird-2",
			"bird-3",
			"bird-4",
		]);
		expect(member.mostLoggedBirds).toHaveLength(5);
		expect(member.mostConsistentBirds).toHaveLength(5);
		expect(member.superDay).toMatchObject({
			date: "2025-01-15",
			uniqueBirds: 7,
			sightings: 7,
			birdIds: [
				"bird-0",
				"bird-1",
				"bird-2",
				"bird-3",
				"bird-4",
				"bird-5",
				"bird-6",
			],
		});
	});

	it("recognizes year-round activity before other archetypes", () => {
		const sightings = Array.from({ length: 10 }, (_, index) => {
			const month = String(index + 1).padStart(2, "0");
			return makeSighting(
				"member-a",
				"bird-steady",
				`2025-${month}-15`,
				`2025-${month}-15T10:00:00Z`,
			);
		});
		const result = computeGroupWrapped(
			makeInput({
				group: {
					id: "solo",
					name: "Solo",
					memberIds: ["member-a"],
					createdAt: 1,
				},
				members: [{ id: "member-a", displayName: "A", photoURL: null }],
				sightings,
			}),
		);

		expect(result.members["member-a"]).toMatchObject({
			activeMonthsCount: 10,
			longestMonthStreak: 10,
			peakMonth: "2025-01",
			quietestActiveMonth: "2025-01",
			mostConsistentBirds: [{ birdId: "bird-steady", monthsCount: 10 }],
			archetype: "year_round_steady",
		});
	});
});
