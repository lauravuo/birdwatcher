import type { GroupWrapped } from "../src/types/wrapped";
import { seedGroup } from "./helpers/firestore-helpers";
import { expect, test } from "./helpers/fixtures";
import { seedWrappedSnapshot } from "./helpers/wrapped-admin";

function snapshotFor(
	groupId: string,
	userId: string,
	year = 2025,
): GroupWrapped {
	return {
		group: {
			id: groupId,
			name: "Creekside Birders",
			year,
			generatedAt: `${year}-12-31T12:00:00.000Z`,
			memberCount: 1,
			activeMemberCount: 1,
			totalSightings: 4,
			totalUniqueBirds: 4,
			monthlyCounts: [],
			peakMonth: null,
			busiestDay: null,
			topSharedBirds: [{ birdId: "harakka", memberCount: 1 }],
			leaderboard: [
				{
					userId,
					displayName: "Wrapped Tester",
					photoURL: null,
					totalSightings: 4,
					uniqueBirds: 4,
					groupFirstsCount: 0,
				},
			],
		},
		members: {
			[userId]: {
				userId,
				displayName: "Wrapped Tester",
				photoURL: null,
				totalSightings: 4,
				uniqueBirds: 4,
				avgSightingsPerBird: 1,
				firstSighting: { birdId: "harakka", date: "2025-01-02" },
				lastSighting: { birdId: "punatulkku", date: "2025-04-02" },
				monthlyCounts: [
					{ month: "2025-01", sightings: 1, uniqueBirds: 1 },
					{ month: "2025-02", sightings: 1, uniqueBirds: 1 },
					{ month: "2025-03", sightings: 1, uniqueBirds: 1 },
					{ month: "2025-04", sightings: 1, uniqueBirds: 1 },
				],
				peakMonth: "2025-01",
				quietestActiveMonth: "2025-01",
				activeMonthsCount: 4,
				longestMonthStreak: 4,
				longestDayStreak: 1,
				weekdaySightings: 3,
				weekendSightings: 1,
				weekendPct: 25,
				superDay: {
					date: "2025-04-02",
					uniqueBirds: 1,
					sightings: 1,
					birdIds: ["punatulkku"],
				},
				mostLoggedBirds: [{ birdId: "harakka", count: 1 }],
				mostConsistentBirds: [{ birdId: "harakka", monthsCount: 1 }],
				firstSeenByBird: {
					harakka: "2025-01-02",
					varis: "2025-02-02",
					talitiainen: "2025-03-02",
					punatulkku: "2025-04-02",
				},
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
			},
		},
	};
}

test.describe("Birdwatcher Wrapped", () => {
	test("home entry prefers the current year when that snapshot exists", async ({
		authenticatedPage: page,
		user,
	}) => {
		const groupId = await seedGroup({
			name: "Creekside Birders",
			ownerId: user.uid,
			memberIds: [user.uid],
		});
		const currentYear = Number(
			new Intl.DateTimeFormat("en", {
				timeZone: "Europe/Helsinki",
				year: "numeric",
			}).format(new Date()),
		);
		await seedWrappedSnapshot(
			groupId,
			currentYear - 1,
			snapshotFor(groupId, user.uid, currentYear - 1),
		);
		await seedWrappedSnapshot(
			groupId,
			currentYear,
			snapshotFor(groupId, user.uid, currentYear),
		);

		await page.goto("/");
		await expect(page.locator(".wrapped-entry-link")).toHaveAttribute(
			"href",
			`/wrapped/${currentYear}?group=${groupId}`,
		);
	});

	test("home entry falls back to the previous year when current is missing", async ({
		authenticatedPage: page,
		user,
	}) => {
		const groupId = await seedGroup({
			name: "Creekside Birders",
			ownerId: user.uid,
			memberIds: [user.uid],
		});
		const currentYear = Number(
			new Intl.DateTimeFormat("en", {
				timeZone: "Europe/Helsinki",
				year: "numeric",
			}).format(new Date()),
		);
		await seedWrappedSnapshot(
			groupId,
			currentYear - 1,
			snapshotFor(groupId, user.uid, currentYear - 1),
		);

		await page.goto("/");
		await expect(page.locator(".wrapped-entry-link")).toHaveAttribute(
			"href",
			`/wrapped/${currentYear - 1}?group=${groupId}`,
		);
	});

	test("navigates the mobile deck, answers the quiz, and supports keyboard controls", async ({
		authenticatedPage: page,
		user,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const groupId = await seedGroup({
			name: "Creekside Birders",
			ownerId: user.uid,
			memberIds: [user.uid],
		});
		await seedWrappedSnapshot(groupId, 2025, snapshotFor(groupId, user.uid));
		await page.goto(`/wrapped/2025?group=${groupId}`);

		await expect(
			page.getByRole("heading", { name: "Your 2025" }),
		).toBeVisible();
		await page.keyboard.press("ArrowRight");
		await expect(page.getByText("2 of 9")).toBeVisible();
		await expect(
			page
				.locator(".wrapped-postcard")
				.first()
				.locator(".wrapped-bird-image-link"),
		).toHaveAttribute("href", "https://fi.wikipedia.org/wiki/Harakka");

		await page.getByRole("button", { name: /Mini quiz/ }).click();
		await expect(
			page.getByRole("heading", { name: "Can you name that bird?" }),
		).toBeVisible();
		await page.locator(".wrapped-quiz-options button").first().click();
		await expect(page.locator(".wrapped-quiz-answer").first()).toBeVisible();

		await page.keyboard.press("Escape");
		await expect(page).toHaveURL("/");
	});

	test("shows a friendly message when the group-year snapshot is missing", async ({
		authenticatedPage: page,
		user,
	}) => {
		await page.setViewportSize({ width: 390, height: 844 });
		const groupId = await seedGroup({
			name: "No Wrapped Yet",
			ownerId: user.uid,
			memberIds: [user.uid],
		});
		await page.goto(`/wrapped/2024?group=${groupId}`);
		await expect(page.getByTestId("wrapped-missing")).toContainText(
			"Wrapped for 2024 isn't ready yet",
		);
		await expect(
			page.getByRole("link", { name: "Back to Birdwatcher" }),
		).toBeVisible();
	});
});
