# CSDC101 Coding Kickoff Completion Website

A static, deployable classroom activity that:

1. embeds the supplied HTML5 game;
2. detects a successful `onGameOver("win")` event;
3. asks for the learner's name, section, and screenshot/photo proof;
4. generates a downloadable certificate and proof receipt as PNG files.

## Important rights notice

The game files are third-party copyrighted material. This project does **not** grant permission to publish, redistribute, or publicly host them. Confirm that you have the copyright owner's permission or another valid authorization before deploying the game publicly. You may still use the wrapper with any HTML5 game you own or are authorized to host.

## Static-site privacy behavior

The selected proof image is processed entirely in the learner's browser. It is **not uploaded or stored** by this project. Learners must download the generated certificate and proof receipt, then submit both files through your LMS, Google Classroom, Canvas, Moodle, or another approved channel.

A real online collection system requires a backend or storage service and appropriate student privacy controls.

The certificate and record ID are generated in the browser and are not cryptographically verified or tamper-proof. Use the matching proof receipt and your LMS submission record when validating completion.

## Customize the activity

Open `app.js` and edit the `SITE_CONFIG` object near the top:

```js
const SITE_CONFIG = Object.freeze({
  courseTitle: 'CSDC101 · Fundamentals of Programming',
  activityTitle: 'Nickelodeon Coding Kickoff',
  institution: 'Ateneo de Naga University',
  issuerName: 'Ian Peter L. Lastimosa',
  requiredWins: 1,
  maxProofSizeMB: 12,
  completionStorageKey: 'csdc101-coding-kickoff-completion-v1'
});
```

`requiredWins: 1` unlocks the form after one successful round. Increase it only if the game emits one win event per required stage and you have tested that behavior.

## Test locally

Do not open `index.html` by double-clicking it. The game loads assets through browser requests and needs a local web server.

From this folder, run either:

```bash
python -m http.server 8000
```

or:

```bash
npx serve .
```

Then open:

```text
http://localhost:8000
```

## Deploy to Netlify

### Drag-and-drop

1. Extract this project ZIP.
2. Sign in to Netlify.
3. Open Netlify Drop.
4. Drag the whole project folder into the upload area.
5. Open the generated site URL and test the game, completion event, image selection, and both downloads.

### Git repository

- Build command: leave blank
- Publish directory: `.`

## Deploy to Vercel

1. Upload the project to a GitHub, GitLab, or Bitbucket repository.
2. Import the repository into Vercel.
3. Select **Other** as the framework preset.
4. Leave the build command blank.
5. Use `.` as the output directory if Vercel asks for one.
6. Deploy and test on the generated HTTPS address.

## Completion detection

The parent page connects to the game's `nick_sdk` bridge inside the same-origin iframe. When the game emits:

```text
onGameOver("win")
```

the certificate form unlocks. The iframe is sandboxed without top-navigation permission, which helps prevent the archived game from navigating the entire classroom page.

## Files

- `index.html` — activity page and form
- `styles.css` — responsive styling
- `app.js` — game event bridge, validation, certificate drawing, and downloads
- `game/` — supplied HTML5 game package
- `netlify.toml` — static publish configuration
- `vercel.json` — static response headers
- `RIGHTS-NOTICE.md` — publishing and ownership reminder

## Browser notes

Use a current version of Chrome, Edge, Firefox, or Safari. Audio may require an initial click. The game and certificate generation should be tested on the actual deployment URL before assigning the activity.
