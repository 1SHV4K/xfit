# Product overview

The planned free extension adds category controls inside X’s bookmarks page. Users can create, rename or delete categories, organize links they previously saved, move links between categories, and switch views in place. An anchored picker after a native save depends on validating a supported interaction. Pasting a permalink provides an independent path.

The intended MVP works without registration. Local post IDs, canonical URLs and category associations form the library. A future optional extension account could back up and synchronize this data through our backend. A user could supply an X username as a label. Verifying account ownership would require a separate identity mechanism. No paid X API dependency is planned.

Phase 0 uses one experimental library, fixed categories and five synthetic references. It requests extension storage and a content-script match on HTTPS x.com. Users choose which link to add. The planned Dexie, Firebase Authentication and Cloudflare services are outside this experiment.
