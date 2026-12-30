# Emma Burkett: project portfolio

A plain HTML, CSS and JavaScript site. No build step, no server code, no outside scripts.

![Kelp canopy and water temperature in the Santa Barbara Channel, 2008 to 2026](assets/kelp.gif)

![Gorillas on a forest floor, filmed by a wildlife camera](assets/gorillas/16.webp)

## Files

- `index.html`: the page
- `resume.pdf`: my resume
- `assets/theme.js`: dark and light mode. The page starts dark, a button switches it, and nothing is stored
- `assets/side.js`: marks the current part of the page in the side menu
- `assets/reading.js`: replays 26 seconds of my own reading, recorded with my webcam tool. It uses no camera and saves or sends nothing. Its data comes from `tools/build_reading.py`
- `assets/gorillas.js`: the gorilla clip player; its pictures and boxes are made by `tools/build_gorillas.py`
- `assets/walking.js`: the two charts in the walking study. The numbers come from the project's finished R report
- `assets/kelp.js`: the interactive map, slider and chart
- `assets/kelp-data.js`: the summarized data the map draws, made by `tools/build_data.py`
- `tools/build_data.py`: turns the raw downloads into that file, the land, sea-floor and side-menu pictures, and the GIF
- Pictures ending in `-small` are the lighter copies that phones load

## Data

- Kelp canopy: Bell, T., K. Cavanaugh, and D. Siegel. 2026. SBC LTER Landsat kelp biomass, ver 34. https://doi.org/10.6073/pasta/8d67f78530eadd77aefd85e66f5643de
- Sea surface temperature: NASA JPL MUR v4.1, through NOAA CoastWatch ERDDAP
- Elevation: NOAA NCEI DEM Global Mosaic
- Word counts and lab reading times in the reading section: GECO, the Ghent Eye-Tracking Corpus. Cop, U., Dirix, N., Drieghe, D., & Duyck, W. (2017). Behavior Research Methods, 49, 602–615.
- Gorilla video: Gorilla-SPAC-MoT, Gorilla Watch project (Schall et al.), CC BY 4.0. Cropped, brightened, boxes and body poses added. The white dashed boxes are the dataset's own, drawn by hand.
- Walking study: NHANES 2013–2014, U.S. Centers for Disease Control and Prevention
- Reading passage: part of a study guide I made for An Introduction to Statistical Learning (James et al.)

Fonts: League Gothic, and Portfolio Sans, a shortened copy of Adobe’s Source Sans Pro with only the letters this page needs. Both are under the SIL Open Font License.
