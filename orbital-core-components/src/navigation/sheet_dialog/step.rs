use leptos::{either::Either, ev, html, prelude::*};
use orbital_base_components::{FocusTrap, Handler, OpenBind, ThemedPortal};
use orbital_style::inject_style;

use super::context::{next_step_id, SheetDialogContext};
use super::styles::sheet_dialog_styles;
use crate::{Button, ButtonAppearance};

/// One step of a [`SheetDialog`](crate::SheetDialog): while `open` is true it replaces the
/// dialog's root view, with a Back button and a title above `children`.
///
/// Place it anywhere under the `SheetDialog`, for example next to the control that opens it;
/// it renders into the dialog's step area, not where it sits in the tree. Back and Escape set
/// `open` to `false`. Escape reaches only the topmost step, so it never also closes the drawer
/// or dialog around the sheet. A step outside any `SheetDialog` renders in place.
#[component]
pub fn SheetStep(
    /// Whether the step is shown. The parent owns it: set `true` from the control that opens
    /// the step; Back and Escape write `false`.
    #[prop(into)]
    open: OpenBind,
    /// Heading beside the Back button; also the step's accessible name.
    #[prop(into)]
    title: Signal<String>,
    /// Extra CSS class names merged onto the step root.
    #[prop(optional, into)]
    class: MaybeProp<String>,
    /// `data-testid` on the step root (default `sheet-dialog-step`). The Back button wrapper,
    /// title and body get `-back`, `-title` and `-body` appended.
    #[prop(optional, into)]
    data_testid: MaybeProp<String>,
    /// Step content. Mounted while `open` is true and dropped when the step closes.
    children: ChildrenFn,
) -> impl IntoView {
    inject_style("orbital-sheet-dialog", sheet_dialog_styles());

    let ctx = use_context::<SheetDialogContext>();
    let id = next_step_id();
    let open_signal = open.signal();

    if let Some(ctx) = ctx {
        Effect::new(move |_| {
            if open_signal.get() {
                ctx.push(id);
            } else {
                ctx.remove(id);
            }
        });
        on_cleanup(move || ctx.remove(id));
    }

    let children = StoredValue::new(children);
    let content = move || {
        let testid = data_testid
            .get()
            .unwrap_or_else(|| "sheet-dialog-step".to_string());
        let title_id = format!("orbital-sheet-step-title-{id}");
        let labelled_by = title_id.clone();
        let on_esc = Handler::with(move |_: ev::KeyboardEvent| open.set(false));
        let root = NodeRef::<html::Div>::new();
        #[cfg(any(feature = "hydrate", not(feature = "ssr")))]
        focus::restore_on_close();

        view! {
            <FocusTrap disabled=false active=true on_esc contain_focus=true scope=root>
                <div
                    node_ref=root
                    class=move || {
                        let mut parts = vec!["orbital-sheet-step".to_string()];
                        if ctx.is_some_and(|ctx| !ctx.is_top(id)) {
                            parts.push("orbital-sheet-step--hidden".to_string());
                        }
                        if let Some(extra) = class.get().filter(|c| !c.is_empty()) {
                            parts.push(extra);
                        }
                        parts.join(" ")
                    }
                    role="dialog"
                    aria-modal="false"
                    aria-labelledby=labelled_by
                    data-testid=testid.clone()
                >
                    <div class="orbital-sheet-step__header">
                        <span class="orbital-sheet-step__back" data-testid=format!("{testid}-back")>
                            <Button
                                appearance=ButtonAppearance::Subtle
                                icon=icondata::AiArrowLeftOutlined
                                attr:aria-label="Back"
                                on_click=Callback::new(move |_| open.set(false))
                            />
                        </span>
                        <h3
                            id=title_id
                            class="orbital-sheet-step__title"
                            data-testid=format!("{testid}-title")
                        >
                            {move || title.get()}
                        </h3>
                    </div>
                    <div class="orbital-sheet-step__body" data-testid=format!("{testid}-body")>
                        {children.with_value(|children| children())}
                    </div>
                </div>
            </FocusTrap>
        }
    };

    view! {
        <Show when=move || open_signal.get()>
            {match ctx {
                Some(ctx) => Either::Left(view! {
                    <ThemedPortal immediate=true mount_ref=Some(ctx.layer)>
                        {content()}
                    </ThemedPortal>
                }),
                None => Either::Right(content()),
            }}
        </Show>
    }
}

#[cfg(any(feature = "hydrate", not(feature = "ssr")))]
mod focus {
    use leptos::prelude::*;
    use send_wrapper::SendWrapper;
    use wasm_bindgen::JsCast;
    use web_sys::HtmlElement;

    /// Remembers the element that has focus as the step opens and, a frame after the step
    /// closes, focuses it again if focus was left on the page body.
    ///
    /// `FocusTrap` restores focus too, but it can run before the root view stops being
    /// `display: none`, and focusing a hidden element does nothing. A frame later the root
    /// is laid out again.
    pub(super) fn restore_on_close() {
        let previous = document()
            .active_element()
            .and_then(|el| el.dyn_into::<HtmlElement>().ok())
            .map(SendWrapper::new);
        on_cleanup(move || {
            let Some(previous) = previous else {
                return;
            };
            request_animation_frame(move || {
                let lost = document()
                    .active_element()
                    .is_none_or(|el| el.tag_name() == "BODY");
                if lost && previous.is_connected() {
                    let _ = previous.focus();
                }
            });
        });
    }
}
