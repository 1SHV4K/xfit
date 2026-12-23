<p align="center">
  <img src="apps/extension/public/icons/icon-128.png" width="88" height="88" alt="">
</p>

<h1 align="center">Xfit — Bookmark Manager for X</h1>

<p align="center">
  Sort posts as you save them. Come back to a category when you need it.
</p>

<p align="center">
  <a href="https://github.com/1SHV4K/xfit/releases"><img alt="Desktop early access" src="https://img.shields.io/badge/desktop-early%20access-30363d"></a>
  <a href="https://github.com/1SHV4K/xfit/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/1SHV4K/xfit?style=flat&amp;color=30363d"></a>
</p>

<p align="center">
  <a href="#get-xfit">Get Xfit</a> ·
  <a href="#organize-your-bookmarks">How to use it</a> ·
  <a href="#privacy-and-backups">Privacy and backups</a> ·
  <a href="https://github.com/1SHV4K/xfit/releases">Releases</a> ·
  <a href="https://github.com/1SHV4K/xfit/issues">Support</a>
</p>

Xfit is a free desktop browser extension for organizing bookmarks directly in X. Keep design references, job leads and weekend reading in separate categories while leaving **All Bookmarks** just as X provides it.

![Xfit demo showing a bookmark moving between Design, Development, Ideas and Uncategorized](.assets/xfit-demo.png)

*The interactive demo uses fictional posts. In X, your own categories appear in Bookmarks.*

## Organize your bookmarks

1. **Save a post on X.** Once X confirms the bookmark, choose an existing category, create one or select **Skip**. Skipping keeps the bookmark.
2. **Find it again.** Open Bookmarks in X and choose a category. Search your saved references, change the sort order or open the original thread.
3. **Organize older saves.** Assign posts you see in Bookmarks or add a post by link. Move a post whenever you like. Deleting a category leaves your bookmarks intact.

Open Xfit from your browser toolbar to rename and reorder categories, choose icons and colors, switch libraries or turn off the automatic picker. You can start as a guest without creating an Xfit account.

## Get Xfit

Chrome and Brave are in early access on desktop. Edge, Opera and Vivaldi are experimental. Firefox is waiting for a signed version.

When a release is available, download the **Chrome unpacked ZIP** from [Releases](https://github.com/1SHV4K/xfit/releases). Choose the Xfit ZIP under **Assets** instead of GitHub’s source archives.

1. Extract the ZIP into a permanent folder.
2. Open `chrome://extensions` or `brave://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Sign in to X and open [Bookmarks](https://x.com/i/bookmarks).

Updates are manual. Export a backup first, replace the files in the same folder and click **Reload** on Xfit in your browser’s extensions page.

## Privacy and backups

- **Local libraries.** Xfit keeps categories, assignments and post links in your browser profile. It does not archive complete posts or media.
- **Optional rich previews.** Enabling previews shares eligible post IDs with the hosted renderer and loads official X embeds. You can turn previews off and use the original links. Protected posts stay link-only.
- **Moving browsers or reinstalling?** Open **Backup** and export your libraries before removing Xfit. Keep the unencrypted JSON file private. To restore, review the import preview and choose a separate library if you’re unsure about merging.

## Need help?

[Report a problem](https://github.com/1SHV4K/xfit/issues/new) with your browser, Xfit version and steps to reproduce it. Remove account details and private links from screenshots. Never attach a backup file.

Xfit is an independent project and is not affiliated with X Corp.
