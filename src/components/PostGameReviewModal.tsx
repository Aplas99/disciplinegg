import { useEffect, useState } from 'react';
import { findItemInCatalog, type DDragonCatalog } from '../services/ddragon';
import type { MatchAuditSummary } from '../services/tauriBridge';
import type {
  ActiveLiveSession,
  ChampionProfile,
  GameReviewEntry,
  MatchupNote,
  PillarRating,
} from '../types/discipline';
import {
  computeDisciplineScore,
  formatGameTime,
  getDisciplineGrade,
} from '../utils/disciplineEngine';
import { ModalDialog } from './ModalDialog';

interface PostGameReviewModalProps {
  open: boolean;
  onClose: () => void;
  champions: ChampionProfile[];
  matchups: MatchupNote[];
  catalog: DDragonCatalog | null;
  audit: MatchAuditSummary | null;
  session: ActiveLiveSession;
  onSubmit: (data: {
    myChampionId: string;
    enemyChampionName: string;
    matchupId?: string;
    outcome: 'Win' | 'Loss';
    gameDurationSec: number;
    hitLevel6AtSec?: number;
    boughtFirstItemAtSec?: number;
    focusGoals: string[];
    ratings: GameReviewEntry['ratings'];
    keyLesson: string;
    appendToMatchup: boolean;
  }) => void;
}

const RATING_OPTIONS: Array<{ value: PillarRating; label: string; tone: string }> = [
  { value: 'executed', label: 'Executed (+25)', tone: 'active-teal' },
  { value: 'partial', label: 'Partial (+14)', tone: 'active' },
  { value: 'missed', label: 'Missed (0)', tone: 'active-danger' },
];

export function PostGameReviewModal({
  open,
  onClose,
  champions,
  matchups,
  catalog,
  audit,
  session,
  onSubmit,
}: PostGameReviewModalProps) {
  const [myChampionId, setMyChampionId] = useState(session.myChampionId);
  const [enemyChampionName, setEnemyChampionName] = useState(session.enemyChampionName);
  const [outcome, setOutcome] = useState<'Win' | 'Loss'>('Win');
  const [ratings, setRatings] = useState<GameReviewEntry['ratings']>({
    level6Discipline: 'executed',
    firstItemWindow: 'executed',
    matchupScript: 'partial',
    resetAndComposure: 'executed',
  });
  const [keyLesson, setKeyLesson] = useState('');
  const [appendToMatchup, setAppendToMatchup] = useState(true);

  useEffect(() => {
    if (open) {
      setMyChampionId(session.myChampionId);
      setEnemyChampionName(session.enemyChampionName);
      setKeyLesson('');
      if (audit) {
        setOutcome(audit.win ? 'Win' : 'Loss');
        setRatings({
          level6Discipline: audit.diedNearLevel6
            ? 'missed'
            : audit.level6AtSec && audit.enemyLevel6AtSec && audit.level6AtSec <= audit.enemyLevel6AtSec
              ? 'executed'
              : 'partial',
          firstItemWindow:
            audit.firstItemWindowTakedowns + audit.firstItemWindowObjectives > 0
              ? 'executed'
              : audit.firstItemAtSec
                ? 'partial'
                : 'missed',
          matchupScript: audit.csAt10 >= 70 ? 'executed' : audit.csAt10 >= 55 ? 'partial' : 'missed',
          resetAndComposure:
            audit.unspentGoldDeaths.length === 0
              ? 'executed'
              : audit.unspentGoldDeaths.length === 1
                ? 'partial'
                : 'missed',
        });
      }
    }
  }, [open, session.myChampionId, session.enemyChampionName, audit]);

  const linkedMatchup = matchups.find(
    (m) =>
      m.myChampionId === myChampionId &&
      m.enemyChampionName.toLowerCase() === enemyChampionName.trim().toLowerCase()
  );

  const score = computeDisciplineScore(ratings);
  const grade = getDisciplineGrade(score);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;

    onSubmit({
      myChampionId,
      enemyChampionName: enemyChampionName.trim(),
      matchupId: linkedMatchup?.id,
      outcome,
      gameDurationSec: Math.max(600, session.elapsedSec || 1680),
      hitLevel6AtSec: session.level6ReachedAtSec,
      boughtFirstItemAtSec: session.firstItemBoughtAtSec,
      focusGoals: session.focusGoals,
      ratings,
      keyLesson,
      appendToMatchup: Boolean(linkedMatchup && appendToMatchup),
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Post-Game Discipline Review"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="post-game-review-form" className="btn btn-primary">
            Log Discipline Review ({score}/100)
          </button>
        </>
      }
    >
      <form id="post-game-review-form" className="stack-md" onSubmit={handleSubmit}>
        <div
          className="card card-accent-gold"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}
        >
          <div>
            <div className="stat-label">Process Over Outcome</div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              Grade your discipline honestly — a 90/100 Loss builds rank faster than a 40/100 Win.
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div className="tabular" style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--gold)' }}>
              {grade.grade} · {score}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{grade.label}</div>
          </div>
        </div>

        {audit ? (
          <div className="info-block stack-sm" style={{ borderColor: 'var(--teal)' }}>
            <div className="info-block-label" style={{ color: 'var(--teal)' }}>
              Objective Riot Match-V5 Timeline Audit ({audit.matchId})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <span className="pill pill-muted tabular">
                KDA {audit.kills}/{audit.deaths}/{audit.assists}
              </span>
              <span className="pill pill-muted tabular">
                CS@10: {audit.csAt10} · CS@14: {audit.csAt14}
              </span>
              <span className={`pill tabular ${audit.diedNearLevel6 ? 'pill-danger' : 'pill-gold'}`}>
                Lvl 6: {audit.level6AtSec ? formatGameTime(audit.level6AtSec) : '—'} vs Enemy{' '}
                {audit.enemyLevel6AtSec ? formatGameTime(audit.enemyLevel6AtSec) : '—'}
                {audit.diedNearLevel6 ? ' (Died near 6!)' : ''}
              </span>
              <span className="pill pill-teal tabular">
                1st Item: {findItemInCatalog(catalog, audit.firstItemId ?? undefined)?.name ?? 'Core'} @{' '}
                {audit.firstItemAtSec ? formatGameTime(audit.firstItemAtSec) : '—'} · Window:{' '}
                {audit.firstItemWindowTakedowns} KP / {audit.firstItemWindowObjectives} Obj
              </span>
              <span className={`pill tabular ${audit.unspentGoldDeaths.length > 0 ? 'pill-danger' : 'pill-success'}`}>
                Unspent-Gold Deaths (≥1200g): {audit.unspentGoldDeaths.length}
              </span>
            </div>
          </div>
        ) : null}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="review-champ">Your Champion</label>
            <select
              id="review-champ"
              className="select"
              value={myChampionId}
              onChange={(e) => setMyChampionId(e.target.value)}
            >
              {champions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.role})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="review-enemy">Enemy Mid Laner</label>
            <input
              id="review-enemy"
              className="input"
              required
              minLength={2}
              value={enemyChampionName}
              onChange={(e) => setEnemyChampionName(e.target.value)}
              data-error="review-enemy-err"
            />
            <span id="review-enemy-err" className="error-msg">
              Error: Enter the enemy champion name (at least 2 characters).
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <span className="stat-label">Match Outcome (Tracked Separately)</span>
            {session.level6ReachedAtSec !== undefined || session.firstItemBoughtAtSec !== undefined ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Logged timings: Lvl 6 {session.level6ReachedAtSec !== undefined ? formatGameTime(session.level6ReachedAtSec) : '—'} · 1st Item{' '}
                {session.firstItemBoughtAtSec !== undefined ? formatGameTime(session.firstItemBoughtAtSec) : '—'}
              </div>
            ) : null}
          </div>
          <div className="segmented" role="group" aria-label="Match outcome">
            <button
              type="button"
              className={outcome === 'Win' ? 'active-teal' : ''}
              onClick={() => setOutcome('Win')}
            >
              Win
            </button>
            <button
              type="button"
              className={outcome === 'Loss' ? 'active-danger' : ''}
              onClick={() => setOutcome('Loss')}
            >
              Loss
            </button>
          </div>
        </div>

        <div className="stack-sm">
          {(
            [
              {
                key: 'level6Discipline',
                title: '1. Level 6 Power Spike Execution',
                desc: 'Did you respect Wave 6 timing, XP lead, and matchup ultimate rules?',
              },
              {
                key: 'firstItemWindow',
                title: '2. First Item Bought Fight Window',
                desc: 'Did you recall cleanly on spike gold and force tempo once completed?',
              },
              {
                key: 'matchupScript',
                title: '3. Matchup-Specific Script & Punish Windows',
                desc: 'Did you play around enemy key cooldowns & levels 1–5 wave plan?',
              },
              {
                key: 'resetAndComposure',
                title: '4. Wave Reset & Composure (Zero Autopilot)',
                desc: 'No unspent-gold fights, no ego chases, stayed calm?',
              },
            ] as const
          ).map((pillar) => (
            <div
              key={pillar.key}
              className="info-block"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <div style={{ maxWidth: '340px' }}>
                <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{pillar.title}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{pillar.desc}</div>
              </div>
              <div className="segmented" role="group" aria-label={pillar.title}>
                {RATING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={ratings[pillar.key] === opt.value ? opt.tone : ''}
                    onClick={() =>
                      setRatings((prev) => ({
                        ...prev,
                        [pillar.key]: opt.value,
                      }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="field">
          <label htmlFor="review-lesson">One Concrete Lesson to Carry Into Next Game</label>
          <span className="hint">Keep it specific to a wave, cooldown, Level 6 rule, or 1st item reset.</span>
          <textarea
            id="review-lesson"
            className="textarea"
            required
            minLength={6}
            placeholder="e.g. Hold Charm until Zed exits R behind me; recall on cannon wave for Malignance before 2nd Dragon."
            value={keyLesson}
            onChange={(e) => setKeyLesson(e.target.value)}
            data-error="review-lesson-err"
          />
          <span id="review-lesson-err" className="error-msg">
            Error: Write at least one short takeaway (6+ characters) to close the accountability loop.
          </span>
        </div>

        {linkedMatchup ? (
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={appendToMatchup}
              onChange={(e) => setAppendToMatchup(e.target.checked)}
            />
            <span>
              Automatically save lesson into{' '}
              <strong>
                {champions.find((c) => c.id === myChampionId)?.name} vs {linkedMatchup.enemyChampionName}
              </strong>{' '}
              Matchup Notes & update spaced repetition
            </span>
          </label>
        ) : (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Tip: Create a matchup note for this pairing in Matchup Ledger to auto-sync future lessons.
          </div>
        )}
      </form>
    </ModalDialog>
  );
}
