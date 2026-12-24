DSH Stock Watch — A-share, index and Hong Kong quotes in the DeepSeek Harness right sidebar, with pinned quotes in the composer.

![Watchlist panel in the right sidebar with group pills, breadth summary and rows](images/panel.png)

![Pinned quote chips in the composer; right-click to open, unpin or remove](images/ticker.png)

- **Search**: click the magnifier to expand the search field, type a name or code (`SH.600519`, `HK.00700`), press Enter for the first match or click a result; new stocks go to the active group. While the search is open you can still switch groups from the pills: the field and results stay open and the add goes to the newly active group.
- **Groups**: one stock can belong to several groups. Click a pill to switch, `+` creates a group, `⋯` (or right-click) opens the group menu: Rename group / Move group left / Move group right / Batch remove stocks / Delete group. Deleting a group removes the stocks that only belong to it; stocks shared with another group stay.
- **Sorting**: custom drag order, added time, name or change percent, with asc/desc; clicking the name or change header also toggles direction.
- **Batch remove**: `⋯` → "Batch remove stocks", click a row to select it (select all is available), then "Remove selected" and confirm. After removing stocks, deleting a group or batch removing, a 5-second Undo bar appears at the bottom.
- **Confirmation**: every destructive action is confirmed in one bottom bar; Cancel has the default focus and Esc or an outside click cancels.
- **Details & pins**: click a row to open the bottom detail card; pin it from the card, or use its `⋯` menu. Pinned composer chips support drag reorder and right-click to open details, unpin or remove.
- **Quotes & data**: the Host fetches Sina and Tencent directly, so quotes spend no model credits; the watchlist, pins and settings stay in this client's local storage.
- **Shortcuts**: open the panel from the trend icon at the bottom of the left sidebar or `Alt+Shift+S`; `Alt+Shift+T` toggles the composer chips by default.
- **Limitations**: trading status is estimated from the regular session (holidays are not detected); US symbols are not supported.
