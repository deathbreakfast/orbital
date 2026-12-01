use std::sync::atomic::{AtomicU64, Ordering};

use leptos::{html, prelude::*};

/// Shared by a [`SheetDialog`](super::SheetDialog) and the steps under it.
///
/// Open steps are portaled into `layer` in the order they open. CSS shows only the last
/// one and hides the root view while the layer holds any step, so which step is on top
/// follows the DOM and needs no shared state.
#[derive(Clone, Copy)]
pub(super) struct SheetDialogContext {
    /// Element the open steps are portaled into.
    pub layer: NodeRef<html::Div>,
}

impl SheetDialogContext {
    pub fn new() -> Self {
        Self {
            layer: NodeRef::new(),
        }
    }
}

static NEXT_STEP_ID: AtomicU64 = AtomicU64::new(1);

/// Unique id for a step's title element.
pub(super) fn next_step_id() -> u64 {
    NEXT_STEP_ID.fetch_add(1, Ordering::Relaxed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn step_ids_are_unique() {
        assert_ne!(next_step_id(), next_step_id());
    }
}
