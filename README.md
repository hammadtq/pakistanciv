# Pakistan as a strategy game

**Live: [hammadtariq.com/pakistanciv](https://hammadtariq.com/pakistanciv/)**

![Pakistan drawn as a hex strategy map with hillshaded terrain, province borders and city banners](web/og.jpg)

An explorable hex map of Pakistan built from public data. It is a way of looking at the data, not a game and not an
official product. Inspired by Andrej Karpathy's [usaciv](https://karpathy.ai/usaciv); all code and art here are original
and drawn in code. Not affiliated with any game or publisher.

- 10,191 hexes of 10 km, 160 districts, 29 lenses on people, education, work, home and land
- District panels with ranks, age groups and workforce; city views; 57 power plants; an almanac of sortable tables
- Every figure names its source; modelled values are labelled as estimates

## How borders are drawn
- Data covers what Pakistan administers: the four provinces, Islamabad, Azad Jammu & Kashmir and Gilgit-Baltistan.
- The outer outline follows Pakistan's official map (Survey of Pakistan), approximated from Natural Earth's Pakistan
  point-of-view boundaries.
- Jammu & Kashmir is disputed and its final status is undecided. The part Pakistan does not administer is hatched and
  carries no data. The dashed red line is the Line of Control. Junagadh & Manavadar are hatched in the same way.
- No line is drawn on the undefined frontier with China east of the Karakoram Pass.
- Nothing here is an authoritative statement on any boundary. Other countries publish different maps of this region.

## What is left out, on purpose
No religion, sect, ethnicity or mother-tongue lenses. No military sites. No GDP or income figures, because none are
official for districts or cities.

## Run
    cd web && python3 -m http.server 8791 --bind 127.0.0.1

Links are shareable: `#lens=litF&d=Lahore`, `#c=Karachi` (city view), `#d=Quetta&tab=work`, `#alm=1`, `#about=1`.

## Rebuild the data
The raw downloads are not in this repository. The fetch steps for the first sources are described in the scripts;
`fetch_extra.py` and `fetch_worldcover.py` download the rest.

    uv venv --python 3.12 .venv
    uv pip install --python .venv/bin/python numpy rasterio shapely pyproj pillow requests pyshp pypdf
    .venv/bin/python pipeline/fetch_extra.py   data/raw           # census table 5, OpenStreetMap roads and rail, power plants
    .venv/bin/python pipeline/build_grid.py    data/raw build     # hexes, terrain, land cover, climate
    .venv/bin/python pipeline/build_vectors.py data/raw build     # rivers, roads, rail, airports, landmarks, plants
    .venv/bin/python pipeline/build_census.py  data/raw build     # Census 2023 PDFs -> district counts (prints validation)
    .venv/bin/python pipeline/build_data.py    data/raw build web/data
    .venv/bin/python pipeline/build_shade.py   data/raw web/data  # hillshade image

`build_census.py` must end with "ALL DISTRICT SUMS MATCH PROVINCE TOTALS". If it does not, do not ship.

## Sources
| Layer | Source | Licence |
|---|---|---|
| Population, age, literacy, work, housing, cities | Census 2023, Pakistan Bureau of Statistics, tables 1, 2, 5, 12, 14, 18, 20, 22-25 | Official statistics |
| Azad J&K district population | AJ&K Bureau of Statistics, "AJ&K at a Glance 2025", citing Census 2023 | Official statistics |
| Gilgit-Baltistan district population | GB Planning & Development Department, "Gilgit-Baltistan at a Glance 2022", citing Census 2017 | Official statistics |
| District boundaries | OCHA / World Food Programme, via the Humanitarian Data Exchange | CC BY-IGO |
| Outline, neighbours, rivers, lakes | Natural Earth 10 m | Public domain |
| Roads and railways | OpenStreetMap contributors | ODbL 1.0 |
| Elevation and hillshade | AWS Terrain Tiles (Mapzen) | Open, attribution required |
| Land cover | ESA WorldCover 2021 v200 | CC BY 4.0 |
| Population grid | WorldPop 2020 | CC BY 4.0 |
| Climate | WorldClim 2.1 | Free for research use |
| Place names | GeoNames | CC BY 4.0 |
| Airports | OurAirports | Public domain |
| Power plants | WRI Global Power Plant Database v1.3.0 (2021) | CC BY 4.0 |
| Landmark coordinates | English Wikipedia | CC BY-SA |

Known limits: the Bureau of Statistics has not published 2023 district tables for Azad J&K or Gilgit-Baltistan. Azad J&K uses the Census 2023 district populations published by its own Bureau of Statistics (population, urban share, growth); Gilgit-Baltistan shows Census 2017 district populations. Other lenses are plain grey there. Grey means missing data; only hatching marks areas Pakistan does not administer.
Hex populations are modelled. The power plant list stops in 2021. The census gives employment status, not occupation.

## Licence
The code is MIT-licensed (see [LICENSE](LICENSE)). That covers the code only. The data files in `web/data` are derived
from the sources above and keep those sources' licences.
