# Ordinary webpage baseline

From the repository root, run `python3 -m http.server 8765 --bind 127.0.0.1 --directory experiments/web-renderer`. Open `http://127.0.0.1:8765/index.html?post=image&method=markup&theme=light`. Choose `post=text|image|video`, `method=markup|factory`, and `theme=light|dark` in the URL. Click the video play control to check playback.

For all six cases, leave the server running and run `RENDERER_ORIGIN=http://127.0.0.1:8765 node tests/web-renderer.mjs`. The default command supplies only the local HTML and JS at a reserved HTTPS test origin. In both modes the browser contacts the official widget and media hosts directly. The test checks visible author/text, a decoded publisher photo, the player and playback after a click. A returned widget or iframe alone does not count.

The standalone webpage uses three fixed public samples. The separate frame client is used only by the nested-frame browser experiment. [Official embedding instructions](https://help.x.com/en/using-x/how-to-embed-a-post)
