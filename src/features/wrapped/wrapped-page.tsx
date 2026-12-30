import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	Link,
	Navigate,
	useLocation,
	useParams,
	useSearchParams,
} from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useUserGroups } from "../../hooks/useUserGroups";
import { getBirds } from "../../lib/birds";
import { getGroupWrapped } from "../../lib/firestore/wrapped";
import type { BirdMap } from "../../types";
import type { GroupWrapped, MemberWrapped } from "../../types/wrapped";
import { WrappedDeck } from "./wrapped-deck";
import { buildQuizQuestions } from "./wrapped-utils";
import "./wrapped.css";

interface LoadedWrapped {
	snapshot: GroupWrapped;
	birds: BirdMap;
}

function emptyMember(userId: string, displayName: string): MemberWrapped {
	return {
		userId,
		displayName,
		photoURL: null,
		totalSightings: 0,
		uniqueBirds: 0,
		avgSightingsPerBird: null,
		firstSighting: null,
		lastSighting: null,
		monthlyCounts: [],
		peakMonth: null,
		quietestActiveMonth: null,
		activeMonthsCount: 0,
		longestMonthStreak: 0,
		longestDayStreak: 0,
		weekdaySightings: 0,
		weekendSightings: 0,
		weekendPct: null,
		superDay: null,
		mostLoggedBirds: [],
		mostConsistentBirds: [],
		firstSeenByBird: {},
		newInAppBirds: [],
		prevYearUniqueBirds: null,
		vsPrevYearPct: null,
		hasPriorYearData: false,
		shareOfGroupSightingsPct: null,
		onlyYouBirds: [],
		groupFirsts: { count: 0, birds: [] },
		closestWin: null,
		missedGroupFavorite: null,
		buddy: null,
		sameDayLoggingPct: null,
		medianLoggingLagDays: null,
		maxLoggingLag: null,
		peakLoggingHour: null,
		archetype: "curious_explorer",
	};
}

function LoadingState() {
	const { t } = useTranslation();
	return (
		<div
			className="wrapped-loading"
			role="status"
			aria-label={t("wrapped.loading")}
		>
			<div className="wrapped-loading-progress" />
			<div className="wrapped-loading-card">
				<span />
				<span />
				<span />
			</div>
		</div>
	);
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
	const { t } = useTranslation();
	return (
		<section className="wrapped-state" role="alert">
			<h1>{t("wrapped.title")}</h1>
			<p>{t("wrapped.loadError")}</p>
			<button type="button" onClick={onRetry}>
				{t("wrapped.retry")}
			</button>{" "}
			<Link to="/">{t("wrapped.backToApp")}</Link>
		</section>
	);
}

export default function WrappedPage() {
	const { currentUser } = useAuth();
	const { groups, loading: groupsLoading } = useUserGroups();
	const { t } = useTranslation();
	const { year: yearParam } = useParams();
	const location = useLocation();
	const [searchParams, setSearchParams] = useSearchParams();
	const [loaded, setLoaded] = useState<LoadedWrapped | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<Error | null>(null);
	const year = Number(yearParam);
	const requestedGroup = searchParams.get("group");
	const selectedGroup =
		groups.find(({ id }) => id === requestedGroup) ?? groups[0];

	useEffect(() => {
		if (!selectedGroup || requestedGroup === selectedGroup.id) return;
		const nextParams = new URLSearchParams(searchParams);
		nextParams.set("group", selectedGroup.id);
		setSearchParams(nextParams, { replace: true });
	}, [requestedGroup, searchParams, selectedGroup, setSearchParams]);

	useEffect(() => {
		if (groupsLoading) return;
		if (!Number.isInteger(year) || year < 1000 || year > 9999) {
			setLoading(false);
			setError(new Error("Invalid Wrapped year"));
			return;
		}
		if (!selectedGroup || !currentUser) {
			setLoading(false);
			setLoaded(null);
			return;
		}
		let cancelled = false;
		setLoading(true);
		setError(null);
		setLoaded(null);
		Promise.all([getGroupWrapped(selectedGroup.id, year), getBirds()])
			.then(([snapshot, birds]) => {
				if (cancelled) return;
				if (snapshot) setLoaded({ snapshot, birds });
				setLoading(false);
			})
			.catch((reason: unknown) => {
				if (cancelled) return;
				setError(reason instanceof Error ? reason : new Error(String(reason)));
				setLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [currentUser, groupsLoading, selectedGroup, year]);

	if (!currentUser)
		return <Navigate to="/" replace state={{ from: location }} />;
	if (groupsLoading || loading) return <LoadingState />;
	if (error) return <ErrorState onRetry={() => window.location.reload()} />;
	if (!groups.length) {
		return (
			<section className="wrapped-state">
				<h1>{t("wrapped.title")}</h1>
				<p>{t("wrapped.noGroups")}</p>
				<Link to="/">{t("wrapped.backToApp")}</Link>
			</section>
		);
	}
	if (!selectedGroup) return <LoadingState />;
	if (!loaded) {
		return (
			<section className="wrapped-state" data-testid="wrapped-missing">
				<h1>{t("wrapped.title")}</h1>
				<p>{t("wrapped.notReady", { year })}</p>
				<Link to="/">{t("wrapped.backToApp")}</Link>
			</section>
		);
	}

	const member =
		loaded.snapshot.members[currentUser.uid] ??
		emptyMember(
			currentUser.uid,
			currentUser.displayName || t("common.anonymous"),
		);
	const quiz = loaded.snapshot.members[currentUser.uid]
		? buildQuizQuestions(
				member,
				loaded.birds,
				selectedGroup.id,
				year,
				currentUser.uid,
			)
		: [];
	const group =
		groups.find(({ id }) => id === loaded.snapshot.group.id) ?? selectedGroup;
	return (
		<WrappedDeck
			year={year}
			group={group}
			member={member}
			snapshot={loaded.snapshot}
			birds={loaded.birds}
			quiz={quiz}
			groups={groups}
			selectedGroup={selectedGroup}
			onGroupChange={(groupId) => {
				const nextParams = new URLSearchParams(searchParams);
				nextParams.set("group", groupId);
				setSearchParams(nextParams);
			}}
		/>
	);
}
