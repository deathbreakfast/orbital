use std::sync::atomic::{AtomicU64, Ordering};

use leptos::{html, prelude::*};

/// Shared by a [`SheetDialog`](super::SheetDialog) and the steps under it.
#[derive(Clone, Copy)]
pub(super) struct SheetDialogContext {
    /// Element the open steps are portaled into.
    pub layer: NodeRef<html::Div>,
    /// Ids of the open steps, oldest first; the last one is shown.
    pub stack: RwSignal<Vec<u64>>,
}

impl SheetDialogContext {
    pub fn new() -> Self {
        Self {
            layer: NodeRef::new(),
            stack: RwSignal::new(Vec::new()),
        }
    }

    pub fn push(&self, id: u64) {
        self.stack.update(|stack| {
            if !stack.contains(&id) {
                stack.push(id);
            }
        });
    }

    pub fn remove(&self, id: u64) {
        self.stack
            .try_update(|stack| stack.retain(|open| *open != id));
    }

    pub fn is_top(&self, id: u64) -> bool {
        self.stack.with(|stack| stack.last() == Some(&id))
    }

    pub fn has_open_step(&self) -> bool {
        self.stack.with(|stack| !stack.is_empty())
    }
}

static NEXT_STEP_ID: AtomicU64 = AtomicU64::new(1);

pub(super) fn next_step_id() -> u64 {
    NEXT_STEP_ID.fetch_add(1, Ordering::Relaxed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn last_opened_step_is_on_top() {
        Owner::new().with(|| {
            let ctx = SheetDialogContext::new();
            assert!(!ctx.has_open_step());
            ctx.push(1);
            ctx.push(2);
            ctx.push(1);
            assert!(ctx.is_top(2));
            assert!(!ctx.is_top(1));
            ctx.remove(2);
            assert!(ctx.is_top(1));
            ctx.remove(1);
            assert!(!ctx.has_open_step());
        });
    }

    #[test]
    fn step_ids_are_unique() {
        assert_ne!(next_step_id(), next_step_id());
    }
}
