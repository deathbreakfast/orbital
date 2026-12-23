use leptos::{context::Provider, prelude::*};
use orbital_macros::component_doc;
use orbital_style::inject_style;

use super::context::SheetDialogContext;
#[cfg(feature = "preview")]
use super::step::SheetStep;
use super::styles::sheet_dialog_styles;

/// `SheetDialog` moves through steps inside one sheet: opening a [`SheetStep`](crate::SheetStep) replaces the sheet's content with that step, and Back returns to where you were.
///
/// It is an in-layout container, usually the content of a bottom [`OverlayDrawer`](crate::OverlayDrawer) on a phone. Its children are the root view. Each `SheetStep` under it, however deep, shows in the sheet's place while its `open` signal is true, with a Back button and a title. The root view stays mounted and only hidden, so scroll targets, form drafts and loaded data are still there when the step closes.
///
/// # When to use
///
/// - A follow-up choice that needs more room than a phone-width row has, such as an Assess or Filters panel opened from a post in a bottom sheet
/// - Short drill-down flows inside a drawer or dialog, where opening a second overlay on top would stack scrims
///
/// Prefer [`Dialog`](crate::Dialog) for a standalone modal decision, [`Popover`](crate::Popover) for a small panel next to its trigger on wide screens, and [`Drawer`](crate::Drawer) for the outer sheet itself.
///
/// # Usage
///
/// 1. Put `SheetDialog` inside the sheet's body (for example [`DrawerBody`](crate::DrawerBody)) and give it the root view as children.
/// 2. For each step, create an `RwSignal<bool>` and place a `SheetStep` with that `open` signal and a `title`. It can sit next to the control that opens it, inside a list row or another step.
/// 3. Set the signal to `true` from that control. Back and Escape set it to `false`; you can also close it from your own code.
/// 4. Open a step from inside another step to go one level deeper. Each Back or Escape goes up one level.
///
/// Keyboard and accessibility: opening a step moves focus to its Back button, and Tab stays inside the step until it closes. Escape closes only the topmost step; the drawer or dialog around the sheet stays open, and Escape on the root view reaches it as before. Closing a step returns focus to the control that opened it. The step is a `role="dialog"` region named by its title, and the Back button is labelled "Back".
///
/// Test hooks: the root gets `data_testid` (default `sheet-dialog`) and its root view `{data_testid}-root`. Each step gets its own `data_testid` (default `sheet-dialog-step`) plus `-back`, `-title` and `-body`.
///
/// # Best Practices
///
/// ## Do's
///
/// * Keep step titles short; they truncate on one line beside the Back button
/// * Give each step a `data_testid` derived from its data (for example the post id) when a list opens many steps
/// * Keep the outer drawer's `close_on_esc` on: steps take Escape first and pass it on only at the root
///
/// ## Don'ts
///
/// * Do not put a `SheetDialog` inside a step of another `SheetDialog`; open a nested `SheetStep` instead
/// * Do not use steps for a destructive confirmation; open a [`Dialog`](crate::Dialog) so the choice gets a scrim
///
/// # Examples
///
/// ## Step inside a bottom drawer
/// A bottom drawer holds a thread, and Assess opens as a step in the same sheet. Escape or Back returns to the thread without closing the drawer; a second Escape closes it, because the drawer sets `close_on_esc`.
/// <!-- preview -->
/// ```rust
/// use crate::{Button, DrawerBody, DrawerHeader, DrawerHeaderTitle, DrawerPosition, OverlayDrawer};
/// let drawer_open = RwSignal::new(false);
/// let assess_open = RwSignal::new(false);
/// view! {
///     <div data-testid="sheet-dialog-preview">
///         <Button on_click=Callback::new(move |_| drawer_open.set(true))>"Open discussion"</Button>
///         <OverlayDrawer open=drawer_open position=DrawerPosition::Bottom close_on_esc=true>
///             <DrawerHeader>
///                 <DrawerHeaderTitle>"Discussion"</DrawerHeaderTitle>
///             </DrawerHeader>
///             <DrawerBody>
///                 <SheetDialog data_testid="sheet-dialog-drawer-sheet">
///                     <p>"Ada: The bridge closes Friday for repairs."</p>
///                     <span data-testid="sheet-dialog-drawer-assess">
///                         <Button on_click=Callback::new(move |_| assess_open.set(true))>"Assess"</Button>
///                     </span>
///                     <SheetStep open=assess_open title="Assess" data_testid="sheet-dialog-drawer-step">
///                         <p>"Pick a stance, mark it factual, or flag a bias."</p>
///                     </SheetStep>
///                 </SheetDialog>
///             </DrawerBody>
///         </OverlayDrawer>
///     </div>
/// }
/// ```
///
/// ## Nested steps
/// A step can open another step. The sheet shows the newest one, and each Back or Escape goes up a single level. The wrapper `div` only limits the width so it reads like a phone sheet.
/// <!-- preview -->
/// ```rust
/// use crate::Button;
/// let filters_open = RwSignal::new(false);
/// let topic_open = RwSignal::new(false);
/// view! {
///     <div data-testid="sheet-dialog-nested" style="max-width: 360px;">
///         <SheetDialog data_testid="sheet-dialog-nested-sheet">
///             <p>"Thread settings"</p>
///             <span data-testid="sheet-dialog-nested-open-filters">
///                 <Button on_click=Callback::new(move |_| filters_open.set(true))>"Filters"</Button>
///             </span>
///             <SheetStep open=filters_open title="Filters" data_testid="sheet-dialog-nested-filters">
///                 <p>"Choose which replies to show."</p>
///                 <span data-testid="sheet-dialog-nested-open-topic">
///                     <Button on_click=Callback::new(move |_| topic_open.set(true))>"Topic"</Button>
///                 </span>
///                 <SheetStep open=topic_open title="Topic" data_testid="sheet-dialog-nested-topic">
///                     <p>"Choose a topic for this thread."</p>
///                 </SheetStep>
///             </SheetStep>
///         </SheetDialog>
///     </div>
/// }
/// ```
///
/// ## A step per row
/// Each row owns its own `open` signal and places its `SheetStep` beside its button. The step still fills the whole sheet, not the row, and its test id comes from the row's data.
/// <!-- preview -->
/// ```rust
/// use crate::Button;
/// let authors = ["Ada", "Grace", "Linus"];
/// view! {
///     <div data-testid="sheet-dialog-rows" style="max-width: 360px;">
///         <SheetDialog data_testid="sheet-dialog-rows-sheet">
///             {authors
///                 .into_iter()
///                 .map(|author| {
///                     let open = RwSignal::new(false);
///                     let key = author.to_lowercase();
///                     view! {
///                         <div data-testid=format!("sheet-dialog-rows-row-{key}")>
///                             <p>{format!("{author} posted an update.")}</p>
///                             <Button on_click=Callback::new(move |_| open.set(true))>"Assess"</Button>
///                             <SheetStep
///                                 open=open
///                                 title=format!("Assess {author}")
///                                 data_testid=format!("sheet-dialog-rows-step-{key}")
///                             >
///                                 <p>{format!("Assessing {author}'s post.")}</p>
///                             </SheetStep>
///                         </div>
///                     }
///                 })
///                 .collect_view()}
///         </SheetDialog>
///     </div>
/// }
/// ```
#[component_doc(
    category = "Navigation",
    preview_slug = "sheet-dialog",
    preview_label = "Sheet Dialog",
    preview_icon = icondata::AiSwitcherOutlined,
)]
#[component]
pub fn SheetDialog(
    /// Extra CSS class names merged onto the sheet dialog root.
    #[prop(optional, into)]
    class: MaybeProp<String>,
    /// `data-testid` on the root (default `sheet-dialog`). The root view's wrapper gets `-root` appended.
    #[prop(optional, into)]
    data_testid: MaybeProp<String>,
    /// The root view, shown while no step is open. Holds the [`SheetStep`](crate::SheetStep)s, at any depth.
    children: Children,
) -> impl IntoView {
    inject_style("orbital-sheet-dialog", sheet_dialog_styles());

    let ctx = SheetDialogContext::new();
    let testid = move || {
        data_testid
            .get()
            .unwrap_or_else(|| "sheet-dialog".to_string())
    };

    view! {
        <div
            class=move || {
                let mut parts = vec!["orbital-sheet-dialog".to_string()];
                if let Some(extra) = class.get().filter(|c| !c.is_empty()) {
                    parts.push(extra);
                }
                parts.join(" ")
            }
            data-testid=testid
        >
            <div
                class="orbital-sheet-dialog__root"
                data-testid=move || format!("{}-root", testid())
            >
                // Provider gives the children their own owner, so sibling sheets under one
                // parent don't overwrite each other's context.
                <Provider value=ctx>{children()}</Provider>
            </div>
            <div class="orbital-sheet-dialog__steps" node_ref=ctx.layer></div>
        </div>
    }
}
