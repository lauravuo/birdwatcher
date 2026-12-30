import { useTranslation } from "react-i18next";
import type { BirdMap, Group } from "../../types";
import type { GroupWrapped, MemberWrapped } from "../../types/wrapped";
import {
	BirdCredit,
	BirdImage,
	BirdList,
	BirdName,
	cardBirdIds,
	MonthlyChart,
	SightingPostcard,
	Stat,
	WrappedCard,
} from "./wrapped-display";
import {
	archetypeKeys,
	birdDisplayName,
	formatDate,
	formatHour,
	formatMonth,
	formatNumber,
	formatPercent,
	type WrappedCardId,
	type WrappedQuizQuestion,
} from "./wrapped-utils";

interface WrappedStoriesProps {
	year: number;
	group: Group;
	member: MemberWrapped;
	snapshot: GroupWrapped;
	birds: BirdMap;
	quiz: WrappedQuizQuestion[];
	cards: WrappedCardId[];
	answered: Record<number, string>;
	onAnswer: (questionIndex: number, birdId: string) => void;
	onShare: () => void;
}

export function WrappedStories({
	year,
	group,
	member,
	snapshot,
	birds,
	quiz,
	cards,
	answered,
	onAnswer,
	onShare,
}: WrappedStoriesProps) {
	const { t, i18n } = useTranslation();
	const translate = (key: string) => t(key);
	const formatDayValue = (count: number) =>
		t(count === 1 ? "wrapped.dayValueOne" : "wrapped.dayValue", {
			count: formatNumber(count),
		});
	const formatMonthCount = (count: number) =>
		t(count === 1 ? "wrapped.monthCountOne" : "wrapped.monthCount", { count });
	const formatMonthStreak = (count: number) =>
		t(count === 1 ? "wrapped.monthStreakOne" : "wrapped.monthStreak", {
			count,
		});
	const formatDaysAhead = (count: number) =>
		t(count === 1 ? "wrapped.daysAheadOne" : "wrapped.daysAhead", { count });
	const birdIds = cardBirdIds(member, snapshot);
	const groupHighlights = snapshot.group.topSharedBirds
		.slice(0, 3)
		.map(({ birdId }) => birdId);
	const isPersonal = member.totalSightings > 0;

	return (
		<>
			<WrappedCard cardId="intro">
				<h1>{t("wrapped.yearTitle", { year })}</h1>
				<p className="wrapped-lede">{group.name}</p>
				<div className="wrapped-stats-grid">
					<Stat
						label={t("wrapped.groupSightings")}
						value={snapshot.group.totalSightings}
					/>
					<Stat
						label={t("wrapped.groupSpecies")}
						value={snapshot.group.totalUniqueBirds}
					/>
					<Stat
						label={t("wrapped.yourSightings")}
						value={member.totalSightings}
					/>
					<Stat label={t("wrapped.yourBirds")} value={member.uniqueBirds} />
					{isPersonal && (
						<Stat
							label={t("wrapped.averagePerBird")}
							value={formatNumber(member.avgSightingsPerBird)}
						/>
					)}
				</div>
				{!isPersonal && (
					<p className="wrapped-group-only" data-testid="group-only-highlights">
						{t("wrapped.noPersonalSightings", { year })}
						{groupHighlights.length > 0 && (
							<>
								{" "}
								{t("wrapped.groupBirdHighlights")}{" "}
								{groupHighlights.map((birdId, index) => (
									<span className="wrapped-inline-bird" key={birdId}>
										{index > 0 ? ", " : ""}
										<BirdName
											birdId={birdId}
											translate={translate}
											fallback={t("wrapped.unknownBird")}
										/>
									</span>
								))}
							</>
						)}
					</p>
				)}
			</WrappedCard>

			{isPersonal && cards.includes("bookends") && (
				<WrappedCard cardId="bookends">
					<h2>{t("wrapped.bookendsTitle")}</h2>
					<div className="wrapped-postcards">
						{member.firstSighting && (
							<div>
								<p className="wrapped-subheading">
									{t("wrapped.firstSighting")}
								</p>
								<SightingPostcard
									sighting={member.firstSighting}
									birds={birds}
									translate={translate}
									fallback={t("wrapped.unknownBird")}
								/>
							</div>
						)}
						{member.lastSighting && (
							<div>
								<p className="wrapped-subheading">
									{t("wrapped.lastSighting")}
								</p>
								<SightingPostcard
									sighting={member.lastSighting}
									birds={birds}
									translate={translate}
									fallback={t("wrapped.unknownBird")}
								/>
							</div>
						)}
					</div>
				</WrappedCard>
			)}

			{isPersonal && cards.includes("monthly") && (
				<WrappedCard cardId="monthly">
					<h2>{t("wrapped.monthlyTitle")}</h2>
					<MonthlyChart member={member} locale={i18n.language} />
					<div className="wrapped-metrics-line">
						<span className="wrapped-metric">
							{t("wrapped.activeMonths", { active: member.activeMonthsCount })}
						</span>
						<span className="wrapped-metric">
							{formatMonthStreak(member.longestMonthStreak)}
						</span>
						{member.peakMonth && (
							<span className="wrapped-metric">
								{t("wrapped.peakMonth", {
									month: formatMonth(member.peakMonth, i18n.language),
								})}
							</span>
						)}
						{member.quietestActiveMonth && (
							<span className="wrapped-metric">
								{t("wrapped.quietMonth", {
									month: formatMonth(member.quietestActiveMonth, i18n.language),
								})}
							</span>
						)}
					</div>
				</WrappedCard>
			)}

			{isPersonal && cards.includes("super-day") && (
				<WrappedCard cardId="super-day">
					<h2>{t("wrapped.superDayTitle")}</h2>
					{member.superDay && (
						<div className="wrapped-feature-stat">
							<strong>{member.superDay.uniqueBirds}</strong>
							<span className="wrapped-feature-label">
								{t("wrapped.speciesOn", {
									date: formatDate(member.superDay.date, i18n.language),
								})}
							</span>
							<div className="wrapped-inline-birds">
								{member.superDay.birdIds.map((birdId) => (
									<span className="wrapped-inline-bird" key={birdId}>
										<BirdName
											birdId={birdId}
											translate={translate}
											fallback={t("wrapped.unknownBird")}
										/>
									</span>
								))}
							</div>
						</div>
					)}
					<div className="wrapped-stats-grid">
						<Stat
							label={t("wrapped.dayStreak")}
							value={member.longestDayStreak}
						/>
						<Stat
							label={t("wrapped.weekendShare")}
							value={formatPercent(member.weekendPct)}
						/>
						<Stat
							label={t("wrapped.weekdays")}
							value={member.weekdaySightings}
						/>
						<Stat
							label={t("wrapped.weekends")}
							value={member.weekendSightings}
						/>
					</div>
				</WrappedCard>
			)}

			{isPersonal && cards.includes("regulars") && (
				<WrappedCard cardId="regulars">
					<h2>{t("wrapped.regularsTitle")}</h2>
					<div className="wrapped-columns">
						<div>
							<h3>{t("wrapped.mostLogged")}</h3>
							<ol className="wrapped-ranked-list">
								{member.mostLoggedBirds.map(({ birdId, count }) => (
									<li key={birdId}>
										<BirdName
											birdId={birdId}
											translate={translate}
											fallback={t("wrapped.unknownBird")}
										/>
										<strong>{count}</strong>
									</li>
								))}
							</ol>
						</div>
						<div>
							<h3>{t("wrapped.mostConsistent")}</h3>
							<ol className="wrapped-ranked-list">
								{member.mostConsistentBirds.map(({ birdId, monthsCount }) => (
									<li key={birdId}>
										<BirdName
											birdId={birdId}
											translate={translate}
											fallback={t("wrapped.unknownBird")}
										/>
										<strong>{formatMonthCount(monthsCount)}</strong>
									</li>
								))}
							</ol>
						</div>
					</div>
				</WrappedCard>
			)}

			{isPersonal && cards.includes("year-over-year") && (
				<WrappedCard cardId="year-over-year">
					<h2>{t("wrapped.yoyTitle", { year: year - 1 })}</h2>
					<div className="wrapped-stats-grid">
						<Stat
							label={t("wrapped.vsLastYear")}
							value={formatPercent(member.vsPrevYearPct)}
						/>
						<Stat
							label={t("wrapped.lastYearSpecies")}
							value={member.prevYearUniqueBirds ?? "—"}
						/>
					</div>
					{member.newInAppBirds.length > 0 && (
						<>
							<h3>{t("wrapped.newInApp")}</h3>
							<BirdList
								birdIds={member.newInAppBirds}
								birds={birds}
								translate={translate}
								fallback={t("wrapped.unknownBird")}
								images
							/>
						</>
					)}
				</WrappedCard>
			)}

			{isPersonal && cards.includes("group-firsts") && (
				<WrappedCard cardId="group-firsts">
					<h2>{t("wrapped.firstForGroupTitle")}</h2>
					<p className="wrapped-highlight-number">{member.groupFirsts.count}</p>
					<p>{t("wrapped.firstForGroupSubtitle")}</p>
					<ul className="wrapped-detail-list">
						{member.groupFirsts.birds
							.slice(0, 3)
							.map(({ birdId, date, daysAheadOfSecond }) => (
								<li key={`${birdId}-${date}`}>
									<span>
										<BirdName
											birdId={birdId}
											translate={translate}
											fallback={t("wrapped.unknownBird")}
										/>
									</span>
									<span>{formatDate(date, i18n.language)}</span>
									<strong>
										{daysAheadOfSecond === null
											? "—"
											: formatDaysAhead(daysAheadOfSecond)}
									</strong>
								</li>
							))}
						{member.closestWin && (
							<li className="wrapped-closest-win">
								<span>
									{t("wrapped.closestWin")}:{" "}
									<BirdName
										birdId={member.closestWin.birdId}
										translate={translate}
										fallback={t("wrapped.unknownBird")}
									/>
								</span>
								<span>{formatDate(member.closestWin.date, i18n.language)}</span>
								<strong>
									{t("wrapped.hoursApart", {
										count: formatNumber(member.closestWin.gapMs / 3_600_000),
									})}
								</strong>
							</li>
						)}
					</ul>
				</WrappedCard>
			)}

			{isPersonal && cards.includes("only-you") && (
				<WrappedCard cardId="only-you">
					<h2>{t("wrapped.onlyYouTitle")}</h2>
					<p>
						{t("wrapped.onlyYouSubtitle", {
							count: member.onlyYouBirds.length,
						})}
					</p>
					<BirdList
						birdIds={member.onlyYouBirds}
						birds={birds}
						translate={translate}
						fallback={t("wrapped.unknownBird")}
						images
					/>
				</WrappedCard>
			)}

			{isPersonal && cards.includes("logging") && (
				<WrappedCard cardId="logging">
					<h2>{t("wrapped.loggingTitle")}</h2>
					<p className="wrapped-logging-note">{t("wrapped.loggingTimeNote")}</p>
					<div className="wrapped-stats-grid">
						<Stat
							label={t("wrapped.sameDayLogging")}
							value={formatPercent(member.sameDayLoggingPct)}
						/>
						<Stat
							label={t("wrapped.medianLag")}
							value={
								member.medianLoggingLagDays === null
									? "—"
									: formatDayValue(member.medianLoggingLagDays)
							}
						/>
						<Stat
							label={t("wrapped.peakLoggingHour")}
							value={formatHour(member.peakLoggingHour)}
						/>
						<Stat
							label={t("wrapped.maxLag")}
							value={
								member.maxLoggingLag
									? formatDayValue(member.maxLoggingLag.lagDays)
									: "—"
							}
						/>
					</div>
					{member.maxLoggingLag && (
						<p>
							{t("wrapped.maxLagBird", {
								bird: birdDisplayName(
									member.maxLoggingLag.birdId,
									translate,
									t("wrapped.unknownBird"),
								),
								date: formatDate(member.maxLoggingLag.date, i18n.language),
							})}
						</p>
					)}
				</WrappedCard>
			)}

			{cards.includes("group") && (
				<WrappedCard cardId="group">
					<h2>{t("wrapped.groupCardTitle")}</h2>
					{snapshot.group.busiestDay && (
						<div className="wrapped-group-busiest">
							<span className="wrapped-group-busiest-label">
								{t("wrapped.busiestDay")}
							</span>
							<strong>
								{formatDate(snapshot.group.busiestDay.date, i18n.language)}
							</strong>
							<small>
								{t("wrapped.groupDayDetails", {
									sightings: snapshot.group.busiestDay.sightings,
									members: snapshot.group.busiestDay.activeMemberCount,
								})}
							</small>
						</div>
					)}
					{snapshot.group.topSharedBirds.length > 0 && (
						<>
							<h3>{t("wrapped.topSharedBirds")}</h3>
							<BirdList
								birdIds={snapshot.group.topSharedBirds
									.slice(0, 5)
									.map(({ birdId }) => birdId)}
								birds={birds}
								translate={translate}
								fallback={t("wrapped.unknownBird")}
							/>
						</>
					)}
					{snapshot.group.leaderboard.length > 0 && (
						<div className="wrapped-leaderboard">
							<h3>{t("wrapped.leaderboard")}</h3>
							{snapshot.group.leaderboard.slice(0, 5).map((entry, index) => (
								<div className="wrapped-leaderboard-row" key={entry.userId}>
									<span>
										{index + 1}. {entry.displayName}
									</span>
									<strong>
										{entry.totalSightings} · {entry.uniqueBirds}
									</strong>
								</div>
							))}
						</div>
					)}
					{member.buddy && (
						<div className="wrapped-buddy">
							<h3>{t("wrapped.buddyTitle")}</h3>
							<strong>{member.buddy.displayName}</strong>
							<span className="wrapped-buddy-details">
								{t("wrapped.buddyDetails", {
									matches: member.buddy.sharedDateBirdMatches,
									days: member.buddy.sharedActiveDays,
								})}
							</span>
						</div>
					)}
					{member.missedGroupFavorite && (
						<div className="wrapped-goal">
							<h3>{t("wrapped.nextYearGoal")}</h3>
							<p>
								{t("wrapped.missedFavorite", {
									bird: birdDisplayName(
										member.missedGroupFavorite.birdId,
										translate,
										t("wrapped.unknownBird"),
									),
									count: member.missedGroupFavorite.memberCount,
								})}
							</p>
							{birds[member.missedGroupFavorite.birdId]?.wikiUrl && (
								<a
									href={birds[member.missedGroupFavorite.birdId].wikiUrl}
									target="_blank"
									rel="noopener noreferrer"
								>
									{t("wrapped.learnBird")}
								</a>
							)}
						</div>
					)}
				</WrappedCard>
			)}

			{cards.includes("quiz") && (
				<WrappedCard cardId="quiz">
					<h2>{t("wrapped.quizTitle")}</h2>
					<p>{t("wrapped.quizPrompt")}</p>
					{quiz.map((question, index) => {
						const correctName = birdDisplayName(
							question.birdId,
							translate,
							t("wrapped.unknownBird"),
						);
						const revealed = answered[index] !== undefined;
						return (
							<div className="wrapped-quiz-question" key={question.birdId}>
								<p>
									{t("wrapped.quizNumber", {
										current: index + 1,
										total: quiz.length,
									})}
								</p>
								<BirdImage
									birdId={question.birdId}
									birds={birds}
									name={revealed ? correctName : t("wrapped.quizImageAlt")}
									className={revealed ? "" : "wrapped-quiz-hidden-name"}
									linkToWiki={revealed}
								/>
								<div className="wrapped-quiz-options">
									{question.options.map((option) => (
										<button
											type="button"
											key={option}
											disabled={revealed}
											className={
												revealed && option === question.birdId
													? "is-correct"
													: ""
											}
											onClick={() => onAnswer(index, option)}
										>
											<BirdName
												birdId={option}
												translate={translate}
												fallback={t("wrapped.unknownBird")}
											/>
										</button>
									))}
								</div>
								{revealed && (
									<p className="wrapped-quiz-answer" aria-live="polite">
										{t(
											answered[index] === question.birdId
												? "wrapped.correctAnswer"
												: "wrapped.revealAnswer",
											{
												bird: correctName,
												date: formatDate(question.date, i18n.language),
											},
										)}
									</p>
								)}
							</div>
						);
					})}
				</WrappedCard>
			)}

			<WrappedCard cardId="closing">
				<div className="wrapped-closing-card">
					<p className="wrapped-closing-year">{year}</p>
					<h2>{group.name}</h2>
					<p className="wrapped-archetype">
						{t(`wrapped.archetypes.${archetypeKeys[member.archetype]}.label`)}
					</p>
					<p>
						{t(
							`wrapped.archetypes.${archetypeKeys[member.archetype]}.description`,
						)}
					</p>
					<div className="wrapped-stats-grid wrapped-closing-stats">
						<Stat
							label={t("wrapped.yourSightings")}
							value={member.totalSightings}
						/>
						<Stat label={t("wrapped.yourBirds")} value={member.uniqueBirds} />
						<Stat
							label={t("wrapped.groupBirds")}
							value={snapshot.group.totalUniqueBirds}
						/>
					</div>
					<div className="wrapped-hero-birds">
						{birdIds.slice(0, 4).map((birdId) => {
							const name = birdDisplayName(
								birdId,
								translate,
								t("wrapped.unknownBird"),
							);
							return birds[birdId]?.imageUrl ? (
								<BirdImage
									key={birdId}
									birdId={birdId}
									birds={birds}
									name={name}
								/>
							) : null;
						})}
					</div>
					<button
						type="button"
						onClick={onShare}
						className="wrapped-share-button"
					>
						{t("wrapped.shareSummary")}
					</button>
					<details className="wrapped-credits">
						<summary>{t("wrapped.imageCredits")}</summary>
						<ul>
							{birdIds
								.filter((birdId) => birds[birdId]?.imageUrl)
								.map((birdId) => (
									<li key={birdId}>
										<strong>
											{birdDisplayName(
												birdId,
												translate,
												t("wrapped.unknownBird"),
											)}
										</strong>
										<BirdCredit bird={birds[birdId]} />
									</li>
								))}
						</ul>
					</details>
				</div>
			</WrappedCard>
		</>
	);
}
