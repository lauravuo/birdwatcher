import { describe, expect, it } from "vitest";
import {
	birdDisplayName,
	buildQuizQuestions,
	buildWrappedCards,
	formatDate,
	formatHour,
	formatMonth,
	formatNumber,
	formatPercent,
} from "../../src/features/wrapped/wrapped-utils";
import type { BirdMap } from "../../src/types";
import type {
	GroupWrappedSummary,
	MemberWrapped,
} from "../../src/types/wrapped";

const member = (overrides: Partial<MemberWrapped> = {}): MemberWrapped => ({
	userId: "user-1",
	displayName: "Bird Friend",
	photoURL: null,
	totalSightings: 1,
	uniqueBirds: 1,
	avgSightingsPerBird: 1,
	firstSighting: { birdId: "harakka", date: "2025-01-02" },
	lastSighting: { birdId: "harakka", date: "2025-01-02" },
	monthlyCounts: [{ month: "2025-01", sightings: 1, uniqueBirds: 1 }],
	peakMonth: "2025-01",
	quietestActiveMonth: "2025-01",
	activeMonthsCount: 1,
	longestMonthStreak: 1,
	longestDayStreak: 1,
	weekdaySightings: 1,
	weekendSightings: 0,
	weekendPct: 0,
	superDay: {
		date: "2025-01-02",
		uniqueBirds: 1,
		sightings: 1,
		birdIds: ["harakka"],
	},
	mostLoggedBirds: [{ birdId: "harakka", count: 1 }],
	mostConsistentBirds: [{ birdId: "harakka", monthsCount: 1 }],
	firstSeenByBird: { harakka: "2025-01-02" },
	newInAppBirds: [],
	prevYearUniqueBirds: null,
	vsPrevYearPct: null,
	hasPriorYearData: false,
	shareOfGroupSightingsPct: 100,
	onlyYouBirds: [],
	groupFirsts: { count: 0, birds: [] },
	closestWin: null,
	missedGroupFavorite: null,
	buddy: null,
	sameDayLoggingPct: 100,
	medianLoggingLagDays: 0,
	maxLoggingLag: null,
	peakLoggingHour: 10,
	archetype: "curious_explorer",
	...overrides,
});

const group: GroupWrappedSummary = {
	id: "group-1",
	name: "Bird Friends",
	year: 2025,
	generatedAt: "2025-12-31T12:00:00.000Z",
	memberCount: 1,
	activeMemberCount: 1,
	totalSightings: 1,
	totalUniqueBirds: 1,
	monthlyCounts: [],
	peakMonth: null,
	busiestDay: null,
	topSharedBirds: [],
	leaderboard: [],
};

const birds: BirdMap = Object.fromEntries(
	["harakka", "varis", "talitiainen", "punatulkku"].map((id) => [
		id,
		{ id, imageUrl: `https://example.test/${id}.jpg` },
	]),
);

describe("Wrapped UI helpers", () => {
	it("skips empty personal cards, preserves group highlights, and requires prior history for YoY", () => {
		const noSightings = member({
			totalSightings: 0,
			uniqueBirds: 0,
			avgSightingsPerBird: null,
			firstSighting: null,
			lastSighting: null,
			monthlyCounts: [],
			superDay: null,
			mostLoggedBirds: [],
			mostConsistentBirds: [],
			firstSeenByBird: {},
			sameDayLoggingPct: null,
			medianLoggingLagDays: null,
			peakLoggingHour: null,
		});
		const populatedGroup = {
			...group,
			totalSightings: 8,
			totalUniqueBirds: 4,
			topSharedBirds: [{ birdId: "harakka", memberCount: 1 }],
		};
		expect(buildWrappedCards(noSightings, populatedGroup, [])).toEqual([
			"intro",
			"group",
			"closing",
		]);

		expect(
			buildWrappedCards(
				member({ hasPriorYearData: false, newInAppBirds: ["varis"] }),
				group,
				[],
			),
		).not.toContain("year-over-year");
		expect(
			buildWrappedCards(member({ hasPriorYearData: true }), group, []),
		).toContain("year-over-year");
	});

	it("builds up to three deterministic quiz questions with four unique choices", () => {
		const quizMember = member({
			firstSeenByBird: {
				harakka: "2025-01-02",
				varis: "2025-02-02",
				talitiainen: "2025-03-02",
				punatulkku: "2025-04-02",
			},
		});
		const first = buildQuizQuestions(
			quizMember,
			birds,
			"group-1",
			2025,
			"user-1",
		);
		const second = buildQuizQuestions(
			quizMember,
			birds,
			"group-1",
			2025,
			"user-1",
		);
		expect(first).toEqual(second);
		expect(first).toHaveLength(3);
		for (const question of first) {
			expect(question.options).toHaveLength(4);
			expect(new Set(question.options).size).toBe(4);
			expect(question.options).toContain(question.birdId);
			expect(question.date).toBe(quizMember.firstSeenByBird[question.birdId]);
		}
		expect(
			buildQuizQuestions(
				quizMember,
				{ harakka: birds.harakka },
				"group-1",
				2025,
				"user-1",
			),
		).toEqual([]);
	});

	it("formats dates, months, numbers, percentages, hours, and missing bird translations", () => {
		expect(formatDate("2025-05-01", "en")).toBe("May 1, 2025");
		expect(formatMonth("2025-01", "en")).toBe("Jan");
		expect(formatNumber(1.25, 1)).toBe("1.3");
		expect(formatNumber(null)).toBe("—");
		expect(formatPercent(24.6)).toBe("25%");
		expect(formatPercent(null)).toBe("—");
		expect(formatHour(7)).toBe("07:00");
		expect(formatHour(null)).toBe("—");
		expect(birdDisplayName("unknown_slug", (key) => key, "Unknown bird")).toBe(
			"Unknown bird",
		);
		expect(birdDisplayName("harakka", () => "Magpie", "Unknown bird")).toBe(
			"Magpie",
		);
	});
});
