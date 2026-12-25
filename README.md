# Jazz guitar companion

A static web app: no build step, no server code, no accounts. Audio and video stay on the device.

## Put it online
The microphone and camera need HTTPS (or localhost).

- **Netlify Drop:** drag this folder onto https://app.netlify.com/drop
- **GitHub Pages:** push the folder to a repository, then Settings > Pages > deploy from branch
- **Your own server:** copy the folder to any HTTPS host

Then open the address on your phone and choose "Add to Home Screen".

## Run it locally
    python3 -m http.server 8000
Open http://localhost:8000

## Files
- `engine.js`: chord recognition, key finding, suggestions and guitar grips (no DOM, also runs in Node)
- `index.html`: the interface
- `sw.js`, `manifest.webmanifest`, icons: install and offline use

To adjust recognition, change the values in `P` in `engine.js`. To add a suggestion, add a line in `suggest()`.
