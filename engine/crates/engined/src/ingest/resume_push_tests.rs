//! The real app's launch sends, through a real ingest: the five defines before the attach, then a
//! second `buffTrust.define` seconds into the read, when the client spell table lands with the
//! duration formulas (`index.ts onSpellTableLoaded`; the dev logs of 2026-12-15 showed it on every
//! launch, and the landing refused every checkpoint for it). The late push now waits for the
//! landing: the checkpoint is written, the live fold holds the pushed set, and a launch that
//! resumes from it serves what a full read with the same sends serves.

use std::path::Path;
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};

use super::tests::{attach, wait};
use crate::foldsink::FoldSink;
use crate::ingest::{
    starter, Event, EventSink, ModuleSnapshot, SinkFactory, SinkInputs, SinkReport,
};
use crate::world::{PerfAnswer, SnapshotAnswer, World};

/// The two ends of the gate a launch's first sink holds.
type Hold = Option<(Sender<()>, Receiver<()>)>;

/// A fold that stops at its first event until the test lets it go: the instant the late push
/// arrives, mid-read, made certain.
struct Gate {
    inner: FoldSink,
    hold: Hold,
}

impl EventSink for Gate {
    fn event(&mut self, event: &Event<'_>) {
        if let Some((reached, go)) = self.hold.take() {
            let _ = reached.send(());
            let _ = go.recv();
        }
        self.inner.event(event);
    }
    fn tick(&mut self, now_ms: i64) {
        self.inner.tick(now_ms);
    }
    fn report(&self) -> SinkReport {
        self.inner.report()
    }
    fn snapshot(&self, module: &str) -> Option<ModuleSnapshot> {
        self.inner.snapshot(module)
    }
    fn define(&mut self, family: &str, payload: &Value) -> bool {
        self.inner.define(family, payload)
    }
    fn checkpoint(&self) -> Option<std::io::Result<Vec<u8>>> {
        self.inner.checkpoint()
    }
    fn restore(&mut self, body: &[u8]) -> Result<(), String> {
        self.inner.restore(body)
    }
}

/// The app's sets before the spell table (no formulas) and after it.
fn before() -> Vec<(&'static str, Value)> {
    vec![
        ("alerts", json!([])),
        (
            "buffTrust",
            json!({ "externals": [], "procDebuffs": false, "procSpells": [], "unknownSource": true, "durations": {} }),
        ),
        ("respawn", json!({ "watches": [] })),
        ("combo", json!([])),
        ("roster", json!([])),
    ]
}

fn late() -> Vec<(&'static str, Value)> {
    vec![
        (
            "buffTrust",
            json!({ "externals": ["Rowel"], "procDebuffs": false, "procSpells": [], "unknownSource": true, "durations": {},
                              "clientDurations": { "alacrity": [3, 110], "spirit of wolf": [9, 36] } }),
        ),
        (
            "alerts",
            json!([{ "id": "a1", "name": "a1", "enabled": true, "trigger": { "type": "raw", "regex": "slain" },
                             "volume": 0.8, "sound": { "packId": "classic", "soundId": "bell" }, "audio": "sound" }]),
        ),
    ]
}

/// One launch as the app makes it: the five defines, the attach, the late push at the read's first
/// event. Answers the live world.
fn launch(log: &Path, profile: &Path) -> World {
    let hold: Arc<Mutex<Hold>> = Arc::new(Mutex::new(None));
    let (reached_tx, reached) = channel();
    let (go, go_rx) = channel();
    *hold.lock().expect("lock") = Some((reached_tx, go_rx));
    let held = Arc::clone(&hold);
    let factory: SinkFactory = Arc::new(move |inputs: &SinkInputs<'_>| {
        let hold = held.lock().expect("lock").take();
        Box::new(Gate {
            inner: FoldSink::new(inputs),
            hold,
        })
    });
    let world = World::with_ingest(starter(factory));
    for (family, payload) in before() {
        world.define(family, payload);
    }
    let pushing = world.clone();
    let push = std::thread::spawn(move || {
        reached.recv().expect("the read began");
        for (family, payload) in late() {
            let w = pushing.clone();
            // `World::define` waits for the fold's answer, which comes at the next boundary.
            std::thread::spawn(move || w.define(family, payload));
        }
        wait("the late push held", || {
            pushing
                .held_defines()
                .iter()
                .any(|(f, p)| f == "buffTrust" && p["externals"] == json!(["Rowel"]))
                && pushing
                    .held_defines()
                    .iter()
                    .any(|(f, p)| f == "alerts" && p != &json!([]))
        });
        std::thread::sleep(Duration::from_millis(30));
        go.send(()).expect("the fold waits");
    });
    let world = attach(world, log, profile);
    push.join().expect("the push");
    world
}

fn served(world: &World) -> Value {
    let mut out = serde_json::Map::new();
    for module in fold::WIRING_ORDER {
        if let SnapshotAnswer::Snapshot(s) = world.module_snapshot(module) {
            out.insert(
                (*module).to_owned(),
                json!({ "seq": s.seq, "state": s.state.as_json() }),
            );
        }
    }
    Value::Object(out)
}

fn ingest(world: &World) -> protocol::generated::PerfIngest {
    match world.perf_snapshot() {
        PerfAnswer::Perf(p) => p.ingest,
        PerfAnswer::Unavailable(why) => panic!("perf: {why}"),
    }
}

#[test]
fn the_apps_late_push_waits_for_the_landing_and_a_resume_serves_what_a_full_read_serves() {
    let dir = std::env::temp_dir().join(format!("engined-resume-push-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    for p in ["profile", "fresh"] {
        std::fs::create_dir_all(dir.join(p)).expect("a scratch profile");
    }
    let fixture = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures/cw2-loadout-swap-aug2.log");
    let text = std::fs::read_to_string(fixture).expect("the fixture");
    let lines: Vec<&str> = text.split_inclusive('\n').collect();
    let log = dir.join("eqlog_Primitive_freeport.txt");
    std::fs::write(&log, lines[..lines.len() * 2 / 3].concat()).expect("the log");
    let file = dir.join("profile/fold-checkpoint/primitive_freeport.json");

    // Launch 1: a full read with the late push in it. The checkpoint is written (it was refused),
    // and the live world holds the late set.
    let first = launch(&log, &dir.join("profile"));
    wait("the checkpoint", || file.exists());
    let SnapshotAnswer::Snapshot(alerts) = first.module_snapshot("alerts") else {
        panic!("an alerts snapshot");
    };
    assert_eq!(
        alerts.state.as_json()["defs"],
        late()[1].1,
        "the late push applied at the landing"
    );
    drop(first);

    // Launch 2 resumes from it with the same sends; launch 3 reads the same log whole, fresh.
    std::fs::write(&log, text.as_bytes()).expect("the log grew");
    let resumed = launch(&log, &dir.join("profile"));
    assert!(
        ingest(&resumed).resumed_at.is_some(),
        "the second launch resumed"
    );
    let whole = launch(&log, &dir.join("fresh"));
    assert_eq!(ingest(&whole).full_read.as_deref(), Some("no checkpoint"));
    assert_eq!(
        fold::first_difference(&served(&whole), &served(&resumed)),
        None
    );
    drop(resumed);
    drop(whole);
    let _ = std::fs::remove_dir_all(&dir);
}
