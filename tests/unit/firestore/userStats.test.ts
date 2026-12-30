import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock Firebase Firestore
vi.mock("firebase/firestore", async () => {
	return {
		getFirestore: vi.fn(),
		collection: vi.fn(),
		doc: vi.fn(() => ({ id: "mock-group-id" })),
		query: vi.fn(),
		where: vi.fn(),
		orderBy: vi.fn(),
		getDocs: vi.fn(),
		getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
		addDoc: vi.fn(),
		runTransaction: vi.fn(async (_db, updateFunction) => {
			const mockTransaction = {
				get: vi.fn().mockResolvedValue({
					exists: () => true,
					data: () => ({ groupIds: ["group-1", "group-2"] }),
					id: "mock-user-id",
					ref: { id: "mock-user-id" },
				}),
				set: vi.fn(),
				update: vi.fn(),
			};
			return await updateFunction(mockTransaction);
		}),
		arrayUnion: vi.fn((val) => ["arrayUnion", val]),
		limit: vi.fn(),
		startAfter: vi.fn(),
		documentId: vi.fn(() => "documentId()"),
	};
});

// Mock Firebase Config
vi.mock("../../../src/lib/firebase", () => ({
	db: {},
}));

describe("Firestore user stats", () => {
	beforeEach(() => {
		vi.resetAllMocks();
	});

	describe("getUsersStats", () => {
		it("fetches stats for multiple users (no year)", async () => {
			const { getDocs, where } = await import("firebase/firestore");
			const mockStats = [
				{
					id: "user-1_2024",
					data: () => ({
						userId: "user-1",
						year: 2024,
						stats: {
							"2024-01": ["bird1", "bird2"],
						},
					}),
				},
				{
					id: "user-1_2023",
					data: () => ({
						userId: "user-1",
						year: 2023,
						stats: {
							"2023-12": ["bird3"],
						},
					}),
				},
				{
					id: "user-2_2024",
					data: () => ({
						userId: "user-2",
						year: 2024,
						stats: {
							"2024-01": ["bird1"],
						},
					}),
				},
			];

			const mockSnapshot = {
				// biome-ignore lint/suspicious/noExplicitAny: Mocking complex object
				forEach: (callback: (doc: any) => void) => mockStats.forEach(callback),
			};
			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getUsersStats } = await import(
				"../../../src/lib/firestore/userStats"
			);
			const statsMap = await getUsersStats(["user-1", "user-2"]);

			expect(statsMap.size).toBe(2);
			// Should merge stats from multiple years
			expect(statsMap.get("user-1")).toEqual({
				"2024-01": ["bird1", "bird2"],
				"2023-12": ["bird3"],
			});
			expect(statsMap.get("user-2")).toEqual({
				"2024-01": ["bird1"],
			});

			expect(where).toHaveBeenCalledWith("userId", "in", ["user-1", "user-2"]);
		});

		it("fetches specific year stats by ID if year provided", async () => {
			const { getDocs, documentId, where } = await import("firebase/firestore");
			const mockStats = [
				{
					id: "user-1_2024",
					data: () => ({
						userId: "user-1",
						stats: {
							"2024-01": ["bird1"],
							"2024-02": ["bird3"],
						},
					}),
				},
			];

			const mockSnapshot = {
				// biome-ignore lint/suspicious/noExplicitAny: Mocking complex object
				forEach: (callback: (doc: any) => void) => mockStats.forEach(callback),
			};
			// @ts-expect-error: Mocking
			vi.mocked(getDocs).mockResolvedValue(mockSnapshot);

			const { getUsersStats } = await import(
				"../../../src/lib/firestore/userStats"
			);
			const statsMap = await getUsersStats(["user-1"], 2024);

			const user1Stats = statsMap.get("user-1");
			expect(user1Stats).toBeDefined();
			expect(user1Stats).toEqual({
				"2024-01": ["bird1"],
				"2024-02": ["bird3"],
			});

			// Verify we queried by documentId IN [user-1_2024]
			expect(where).toHaveBeenCalledWith(documentId(), "in", ["user-1_2024"]);
		});
	});
});
