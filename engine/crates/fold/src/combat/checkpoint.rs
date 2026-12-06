//! The combat engine's part of the fold checkpoint: the whole engine, one line of compact JSON
//! (`crate::persist`, `crate::checkpoint`). Every field of `EngineState` derives `Serialize` +
//! `Deserialize`, so a new one that cannot be saved is a compile error.

use super::CombatEngine;

impl CombatEngine {
    /// The checkpoint: the whole engine.
    ///
    /// # Errors
    /// A value serde cannot write.
    pub fn save_state(&self, out: &mut dyn std::io::Write) -> serde_json::Result<()> {
        crate::persist::to_writer(out, self)
    }

    /// Put back what [`CombatEngine::save_state`] wrote.
    ///
    /// # Errors
    /// A body this engine cannot read; the engine is then unchanged.
    pub fn restore_state(&mut self, json: &[u8]) -> Result<(), String> {
        *self = serde_json::from_slice(json).map_err(|e| e.to_string())?;
        Ok(())
    }
}
