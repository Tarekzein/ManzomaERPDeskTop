# Arabic user guides

PDFs in `docs/user-guides/` come from the real screens of an isolated sample company.

    node build.mjs        # capture every role (about 30 minutes); prints OUTPUT <dir>
    node control.mjs      # capture the licensing dashboard; prints OUTPUT <dir>
    node pdf.mjs <capture dir> <control dir>

`node build.mjs cashier,technician --only=topic-id` retakes part of it; pass several capture
directories to `pdf.mjs` separated by commas (later ones win). Build the app first
(`npm run build`) so the game screen exists. Text lives in `content-*.mjs` and `meta.mjs`;
each topic names the permission it needs, so a role's guide follows its real permissions.
