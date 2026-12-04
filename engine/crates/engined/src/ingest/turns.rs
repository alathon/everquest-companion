//! How long the ingest thread is busy at a stretch on the live tail — `perf.snapshot`'s `turns`
//! (efficiency review 2026-12-03).
//!
//! Every read the app asks is answered at the next boundary of this thread, so a read waits out
//! whatever stretch of work the thread is in. The owner's slow-read log showed live module reads
//! of 1.4 to 8.4 s with nothing to say why; this is the engine's half of the answer. A stretch is
//! one turn of the tail loop or one wake of its nap. Each is timed by phase, and one that ran
//! [`SLOW`] or longer is counted under the phase that took most of it.
//!
//! Cheap by construction: a few `Instant::now()` reads per turn, and nothing kept per stretch.

use std::time::{Duration, Instant};

/// A stretch this long or longer is counted as slow.
pub(crate) const SLOW: Duration = Duration::from_millis(100);

/// The four phases of a stretch, in the loop's order.
#[derive(Debug, Clone, Copy)]
pub(crate) enum Phase {
    /// The file read and the fold of what it held.
    Drain,
    /// The heartbeat (`EventSink::tick`); the minute's state save rides it.
    Tick,
    /// Reads and writes answered, and the live progress frame.
    Asks,
    /// Fires, con cards, misses, and the view frames.
    Serve,
}

/// One stretch being timed.
pub(crate) struct Turn {
    started: Instant,
    mark: Instant,
    phases: [Duration; 4],
}

impl Turn {
    pub(crate) fn start() -> Self {
        let now = Instant::now();
        Self {
            started: now,
            mark: now,
            phases: [Duration::ZERO; 4],
        }
    }

    /// The time since the last lap was spent in `phase`.
    pub(crate) fn lap(&mut self, phase: Phase) {
        let now = Instant::now();
        self.phases[phase as usize] += now.duration_since(self.mark);
        self.mark = now;
    }
}

/// The stretches of one generation, as `perf.snapshot` reports them.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Turns {
    pub timed: u64,
    pub over_100: u64,
    pub over_250: u64,
    pub over_1000: u64,
    pub max_ms: u64,
    /// Slow stretches by the phase that took most of them: drain, tick, asks, serve.
    pub by_phase: [u64; 4],
}

impl Turns {
    /// Count one finished stretch.
    pub(crate) fn take(&mut self, turn: &Turn) {
        let total = turn.mark.duration_since(turn.started);
        self.timed += 1;
        let ms = u64::try_from(total.as_millis()).unwrap_or(u64::MAX);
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
    }
}

#[cfg(test)]
mod tests {
    use super::{Phase, Turn, Turns};
    use std::time::Duration;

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
        turns.take(&stretch(5, 1, 2, 3));
        turns.take(&stretch(10, 240, 5, 5));
        turns.take(&stretch(900, 0, 200, 0));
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
