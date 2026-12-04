/// SheetDialog stylesheet.
pub fn sheet_dialog_styles() -> &'static str {
    r#".orbital-sheet-dialog {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
}

/* Steps portal into __steps in the order they open: the root view hides while any
   step is there, and every step but the newest hides. */
.orbital-sheet-dialog:has(> .orbital-sheet-dialog__steps > *) > .orbital-sheet-dialog__root,
.orbital-sheet-dialog__steps > :not(:last-child) {
    display: none;
}

.orbital-sheet-step {
    display: flex;
    flex-direction: column;
    min-width: 0;
    outline: none;
}

.orbital-sheet-step__header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--orb-space-inline-sm);
    padding-block: var(--orb-space-block-sm);
    background-color: var(--orb-color-surface-canvas);
}

.orbital-sheet-step__title {
    margin: 0;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--orb-type-family-sans);
    font-size: var(--orb-type-size-md);
    font-weight: var(--orb-type-weight-semibold);
    line-height: var(--orb-type-line-lg);
}

.orbital-sheet-step__body {
    min-width: 0;
    padding-block: var(--orb-space-block-sm);
}
"#
}
