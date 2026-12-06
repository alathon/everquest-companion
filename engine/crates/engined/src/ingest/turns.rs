//! How long the ingest thread is busy at a stretch on the live tail — `perf.snapshot`'s `turns`
//! (efficiency review 2026-12-03).
//!
//! Every read the app asks is answered at the next boundary of this thread, so a read waits out
//! whatever stretch of work the thread is in. The owner's slow-read log showed live module reads
//! of 1.4 to 8.4 s with nothing to say why; this is the engine's half of the answer. A stretch is
//! one turn of the tail loop or one wake of its nap. Each is timed by phase, and one that ran
//! [`SLOW`] or longer is counted under the phase that took most of it.
//!
//! A stretch of [`NOTED`] or longer is also kept on its own, the newest [`NOTED_KEPT`], with what it
//! did: each phase's time, the lines the drain read, the bytes the tick's state save wrote, and the
//! asks answered with the slowest one named (the owner's app logs, 2026-12-05: counts by phase
//! said nothing of WHAT was slow). Main writes each one to slow-reads.log (`slowReads.ts`).
//!
//! Cheap by construction: a few `Instant::now()` reads per turn and per ask, and nothing kept per
//! stretch unless it ran a second or more.

use std::collections::VecDeque;
use std::fmt;
use std::time::{Duration, Instant};

/// A stretch this long or longer is counted as slow.
pub(crate) const SLOW: Duration = Duration::from_millis(100);

/// A stretch this long or longer is also kept on its own ([`Turns::noted`]).
pub(crate) const NOTED: Duration = Duration::from_secs(1);

/// How many noted stretches are kept, the newest: main writes the ones it has not written yet.
pub(crate) const NOTED_KEPT: usize = 8;

/// The four phases of a stretch, in the loop's order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Phase {
    /// The file read and the fold of what it held.
    Drain,
    /// The heartbeat (`EventSink::tick`); the minute's state save rides it.
    Tick,
    /// Reads and writes answered, and the live progress frame.
    Asks,
    /// Fires, con cards, misses, and the view frames.
    Serve,
}

const PHASES: [Phase; 4] = [Phase::Drain, Phase::Tick, Phase::Asks, Phase::Serve];

/// What one ask or write was, for a noted stretch: the wire's op, and the module or family it named.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum AskName {
    Op(&'static str),
    Of(&'static str, String),
}

impl fmt::Display for AskName {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Op(op) => f.write_str(op),
            Self::Of(op, what) => write!(f, "{op} ({what})"),
        }
    }
}

/// The asks and writes one stretch answered: how many, and the slowest with its name.
#[derive(Debug, Default)]
pub(crate) struct Asked {
    n: u64,
    slowest: Option<(Duration, AskName)>,
}

impl Asked {
    /// One ask or write answered, taken off its door at `began`.
    pub(crate) fn took(&mut self, began: Instant, name: AskName) {
        let took = began.elapsed();
        self.n += 1;
        if self.slowest.as_ref().is_none_or(|(d, _)| took > *d) {
            self.slowest = Some((took, name));
        }
    }
}

/// One stretch being timed.
pub(crate) struct Turn {
    started: Instant,
    mark: Instant,
    phases: [Duration; 4],
    /// Lines the drain read.
    lines: u64,
    /// Bytes the tick's state save wrote.
    bytes: u64,
}

impl Turn {
    pub(crate) fn start() -> Self {
        let now = Instant::now();
        Self {
            started: now,
            mark: now,
            phases: [Duration::ZERO; 4],
            lines: 0,
            bytes: 0,
        }
    }

    /// The time since the last lap was spent in `phase`.
    pub(crate) fn lap(&mut self, phase: Phase) {
        let now = Instant::now();
        self.phases[phase as usize] += now.duration_since(self.mark);
        self.mark = now;
    }

    /// The drain read `lines` lines.
    pub(crate) fn drained(&mut self, lines: u64) {
        self.lines += lines;
    }

    /// The tick's state save wrote `bytes` bytes.
    pub(crate) fn wrote(&mut self, bytes: u64) {
        self.bytes += bytes;
    }
}

/// One stretch of [`NOTED`] or longer, with what it did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Noted {
    /// When it ended, epoch milliseconds: the log line says when it happened.
    pub at_ms: i64,
    pub ms: u64,
    /// The phase that took most of it.
    pub phase: Phase,
    /// Each phase's milliseconds: drain, tick, asks, serve.
    pub phases_ms: [u64; 4],
    /// Lines the drain read.
    pub lines: u64,
    /// Bytes the tick's state save wrote.
    pub bytes: u64,
    /// Asks and writes answered.
    pub asks: u64,
    /// The slowest of them, `module.snapshot (gaps)`, and its milliseconds.
    pub slowest_ask: Option<(String, u64)>,
}

fn millis(d: Duration) -> u64 {
    u64::try_from(d.as_millis()).unwrap_or(u64::MAX)
}

/// The stretches of one generation, as `perf.snapshot` reports them.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Turns {
    pub timed: u64,
    pub over_100: u64,
    pub over_250: u64,
    pub over_1000: u64,
    pub max_ms: u64,
    /// Slow stretches by the phase that took most of them: drain, tick, asks, serve.
    pub by_phase: [u64; 4],
    /// The newest stretches of a second or more, oldest first, at most [`NOTED_KEPT`].
    pub noted: VecDeque<Noted>,
}

impl Turns {
    /// Count one finished stretch, with the asks it answered; `now_ms` is read only for a noted one.
    pub(crate) fn take(&mut self, turn: &Turn, asked: Asked, now_ms: impl FnOnce() -> i64) {
        let total = turn.mark.duration_since(turn.started);
        self.timed += 1;
        let ms = millis(total);
        self.max_ms = self.max_ms.max(ms);
        if total < SLOW {
            return;
        }
        self.over_100 += 1;
        self.over_250 += u64::from(ms >= 250);
        self.over_1000 += u64::from(ms >= 1000);
        let mut widest = 0;
        for (i, d) in turn.phases.iter().enumerate() {
            if *d > turn.phases[widest] {
                widest = i;
            }
        }
        self.by_phase[widest] += 1;
        if total < NOTED {
            return;
        }
        if self.noted.len() == NOTED_KEPT {
            self.noted.pop_front();
        }
        self.noted.push_back(Noted {
            at_ms: now_ms(),
            ms,
            phase: PHASES[widest],
            phases_ms: turn.phases.map(millis),
            lines: turn.lines,
            bytes: turn.bytes,
            asks: asked.n,
            slowest_ask: asked
                .slowest
                .map(|(took, name)| (name.to_string(), millis(took))),
        });
    }
}

#[cfg(test)]
mod tests {
    use super::{AskName, Asked, Phase, Turn, Turns, NOTED_KEPT};
    use std::time::{Duration, Instant};

    /// A stretch with its phases set by hand, so no test sleeps.
    fn stretch(drain: u64, tick: u64, asks: u64, serve: u64) -> Turn {
        let mut turn = Turn::start();
        let ms = Duration::from_millis;
        turn.phases = [ms(drain), ms(tick), ms(asks), ms(serve)];
        turn.mark = turn.started + ms(drain + tick + asks + serve);
        turn
    }

    #[test]
    fn a_slow_stretch_is_counted_under_its_widest_phase() {
        let mut turns = Turns::default();
        let clock = || 7;
        turns.take(&stretch(5, 1, 2, 3), Asked::default(), clock);
        turns.take(&stretch(10, 240, 5, 5), Asked::default(), clock);
        turns.take(&stretch(900, 0, 200, 0), Asked::default(), clock);
        assert_eq!(turns.timed, 3);
        assert_eq!(turns.over_100, 2, "the fast stretch is timed, not counted");
        assert_eq!(turns.over_250, 2);
        assert_eq!(turns.over_1000, 1);
        assert_eq!(turns.max_ms, 1100);
        assert_eq!(
            turns.by_phase,
            [1, 1, 0, 0],
            "a state save is a tick, a big fold a drain"
        );
        assert_eq!(turns.noted.len(), 1, "only the stretch of a second or more");
    }

    /// The owner's app logs (2026-12-05): a 1 s+ stretch said only its phase count. Each one is now
    /// kept with what it did, the newest eight, and the clock is read only for those.
    #[test]
    fn a_stretch_of_a_second_or_more_is_kept_with_what_it_did() {
        let mut turns = Turns::default();
        let mut save = stretch(20, 1300, 10, 5);
        save.wrote(3_400_000);
        save.drained(42);
        let mut asked = Asked::default();
        let long_ago = Instant::now()
            .checked_sub(Duration::from_millis(5))
            .unwrap();
        asked.took(Instant::now(), AskName::Op("perf.snapshot"));
        asked.took(long_ago, AskName::Of("module.snapshot", "gaps".to_owned()));
        asked.took(Instant::now(), AskName::Op("combat.snapshot"));
        turns.take(&save, asked, || 1_764_979_200_000);
        turns.take(&stretch(300, 0, 0, 0), Asked::default(), || {
            panic!("not read")
        });
        let [noted] = turns.noted.iter().collect::<Vec<_>>()[..] else {
            panic!("one noted stretch: {:?}", turns.noted);
        };
        assert_eq!(
            (noted.at_ms, noted.ms, noted.phase, noted.phases_ms),
            (1_764_979_200_000, 1335, Phase::Tick, [20, 1300, 10, 5])
        );
        assert_eq!((noted.lines, noted.bytes, noted.asks), (42, 3_400_000, 3));
        let (slowest, ms) = noted.slowest_ask.clone().expect("asks were answered");
        assert_eq!(slowest, "module.snapshot (gaps)");
        assert!(ms >= 5);
        for _ in 0..NOTED_KEPT + 3 {
            turns.take(&stretch(0, 0, 1200, 0), Asked::default(), || 9);
        }
        assert_eq!(turns.noted.len(), NOTED_KEPT, "the newest only");
        assert!(turns
            .noted
            .iter()
            .all(|n| n.at_ms == 9 && n.phase == Phase::Asks));
    }

    #[test]
    fn a_lap_books_the_time_since_the_last_one() {
        let mut turn = Turn::start();
        turn.lap(Phase::Drain);
        turn.lap(Phase::Serve);
        assert!(turn.mark >= turn.started);
        assert_eq!(turn.phases[1], Duration::ZERO);
    }
}
