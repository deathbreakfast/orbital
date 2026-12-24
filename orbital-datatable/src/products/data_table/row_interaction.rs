#[cfg(feature = "hydrate")]
fn target_is_interactive(target: Option<web_sys::EventTarget>) -> bool {
    use wasm_bindgen::JsCast;
    let Some(target) = target else {
        return false;
    };
    let Some(el) = target.dyn_ref::<web_sys::Element>() else {
        return false;
    };
    let tag = el.tag_name().to_ascii_lowercase();
    if matches!(
        tag.as_str(),
        "input" | "button" | "a" | "select" | "textarea" | "label"
    ) {
        return true;
    }
    el.closest("[data-skip-row-click]").ok().flatten().is_some()
}

/// Returns true when the click target should not trigger row-level activation.
pub fn click_target_is_interactive(ev: &leptos::ev::MouseEvent) -> bool {
    #[cfg(feature = "hydrate")]
    {
        target_is_interactive(ev.target())
    }
    #[cfg(not(feature = "hydrate"))]
    {
        let _ = ev;
        false
    }
}

/// Returns true when a key event started on a control inside the card (a
/// button or checkbox) and should not trigger row-level activation.
///
/// Compares against the target, not `currentTarget`: Leptos delegates
/// `keydown`, so `currentTarget` is the delegation root.
pub fn key_target_is_interactive(ev: &leptos::ev::KeyboardEvent) -> bool {
    #[cfg(feature = "hydrate")]
    {
        target_is_interactive(ev.target())
    }
    #[cfg(not(feature = "hydrate"))]
    {
        let _ = ev;
        false
    }
}

/// Returns true for keyboard keys that activate a row/card button.
pub fn keyboard_activates_row(ev: &leptos::ev::KeyboardEvent) -> bool {
    matches!(ev.key().as_str(), "Enter" | " ")
}
