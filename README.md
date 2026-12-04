# Airmere

A small atmospheric observatory for exploring air pressure, wind speed and cloud drift. Choose an instrument, compare six hourly sample readings and save observations in a field notebook. The sample session is built into the app. The notebook and theme preference are stored in the current browser.

## Run locally

Drag the hero instrument to turn it or click to scatter its surface particles. Use the arrow keys on an overview instrument to rotate it, or on the station timeline to compare hours. Press Ctrl+K (Command+K on Mac) to search field studies. The field notebook, sample goal, appearance and demo field list are saved in this browser.

Double-click `Airmere.html` to open the complete observatory offline. Keep the file in the same place and use the same browser to return to your saved readings.

For development, run `python -m http.server 4184 --bind 127.0.0.1` from the project folder and open <http://127.0.0.1:4184/>. To refresh the standalone edition after changes, run `python build_offline.py`.
