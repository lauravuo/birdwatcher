import type { Group, UserProfile } from "./index";
import type { Sighting } from "./sighting";

export interface WrappedGroupMonth {
	month: string;
	sightings: number;
	uniqueBirds: number;
	activeMembers: number;
}

export interface WrappedMemberMonth {
	month: string;
	sightings: number;
	uniqueBirds: number;
}

export interface WrappedBusiestDay {
	date: string;
	activeMemberCount: number;
	sightings: number;
	uniqueBirds: number;
}

export interface WrappedTopBird {
	birdId: string;
	memberCount: number;
}

export interface WrappedLeaderboardEntry {
	userId: string;
	displayName: string;
	photoURL: string | null;
	totalSightings: number;
	uniqueBirds: number;
	groupFirstsCount: number;
}

export interface GroupWrappedSummary {
	id: string;
	name: string;
	year: number;
	generatedAt: string;
	memberCount: number;
	activeMemberCount: number;
	totalSightings: number;
	totalUniqueBirds: number;
	monthlyCounts: WrappedGroupMonth[];
	peakMonth: string | null;
	busiestDay: WrappedBusiestDay | null;
	topSharedBirds: WrappedTopBird[];
	leaderboard: WrappedLeaderboardEntry[];
}

export interface WrappedSightingSummary {
	birdId: string;
	date: string;
}

export interface WrappedSuperDay {
	date: string;
	uniqueBirds: number;
	sightings: number;
	birdIds: string[];
}

export interface WrappedLoggedBird {
	birdId: string;
	count: number;
}

export interface WrappedConsistentBird {
	birdId: string;
	monthsCount: number;
}

export interface WrappedGroupFirst {
	birdId: string;
	date: string;
	daysAheadOfSecond: number | null;
}

export interface WrappedGroupFirsts {
	count: number;
	birds: WrappedGroupFirst[];
}

export interface WrappedClosestWin {
	birdId: string;
	date: string;
	otherUserId: string;
	gapMs: number;
}

export interface WrappedMissedGroupFavorite {
	birdId: string;
	memberCount: number;
}

export interface WrappedBuddy {
	userId: string;
	displayName: string;
	photoURL: string | null;
	sharedDateBirdMatches: number;
	sharedActiveDays: number;
}

export interface WrappedLoggingLag {
	birdId: string;
	date: string;
	lagDays: number;
}

export type WrappedArchetype =
	| "spring_herald"
	| "winter_guardian"
	| "year_round_steady"
	| "group_pioneer"
	| "rare_finder"
	| "weekend_wanderer"
	| "consistent_birder"
	| "curious_explorer";

export interface MemberWrapped {
	userId: string;
	displayName: string;
	photoURL: string | null;
	totalSightings: number;
	uniqueBirds: number;
	avgSightingsPerBird: number | null;
	firstSighting: WrappedSightingSummary | null;
	lastSighting: WrappedSightingSummary | null;
	monthlyCounts: WrappedMemberMonth[];
	peakMonth: string | null;
	quietestActiveMonth: string | null;
	activeMonthsCount: number;
	longestMonthStreak: number;
	longestDayStreak: number;
	weekdaySightings: number;
	weekendSightings: number;
	weekendPct: number | null;
	superDay: WrappedSuperDay | null;
	mostLoggedBirds: WrappedLoggedBird[];
	mostConsistentBirds: WrappedConsistentBird[];
	firstSeenByBird: Record<string, string>;
	newInAppBirds: string[];
	prevYearUniqueBirds: number | null;
	vsPrevYearPct: number | null;
	hasPriorYearData: boolean;
	shareOfGroupSightingsPct: number | null;
	onlyYouBirds: string[];
	groupFirsts: WrappedGroupFirsts;
	closestWin: WrappedClosestWin | null;
	missedGroupFavorite: WrappedMissedGroupFavorite | null;
	buddy: WrappedBuddy | null;
	sameDayLoggingPct: number | null;
	medianLoggingLagDays: number | null;
	maxLoggingLag: WrappedLoggingLag | null;
	peakLoggingHour: number | null;
	archetype: WrappedArchetype;
}

export interface GroupWrapped {
	group: GroupWrappedSummary;
	members: Record<string, MemberWrapped>;
}

export interface ComputeGroupWrappedInput {
	year: number;
	generatedAt: string;
	group: Pick<Group, "id" | "name" | "memberIds" | "createdAt">;
	members: Pick<UserProfile, "id" | "displayName" | "photoURL">[];
	sightings: Sighting[];
	userStatsByYear?: Record<string, Record<string, string[]>>;
	timeZone?: string;
}
